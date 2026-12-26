import { GoogleGenAI } from "@google/genai";
import { loadExerciseCatalog } from "@/lib/exercises";
import { generateStructuredJson, IngestFailure } from "@/lib/gemini-ingest";
import { generateMenuForUser } from "@/lib/menu-generate";
import { dailyTargets, distributeMeals } from "@/lib/nutrition";
import { asRecord } from "@/lib/parse";
import {
  fallbackSessionExercises,
  fallbackSessionNotes,
  filterCatalog,
  parseProgramRequest,
  restWeekdays,
  sessionFocus,
  sessionFocusLabel,
  sessionName,
  shortlistCatalog,
  trainingWeekdays,
  validateSessionExercises,
  type ProgramSessionDraft,
} from "@/lib/program";
import { programPrompt, programResponseSchema } from "@/lib/program-ai";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 300;

type ParsedExercise = {
  exercise_id: string;
  alternatives: string[];
};

type ParsedSession = {
  weekday: number;
  nombre: string;
  enfoque: string;
  notas: string;
  exercises: ParsedExercise[];
};

function parseGeminiSessions(value: unknown): ParsedSession[] {
  const record = asRecord(value);
  if (!record || !Array.isArray(record.sessions)) return [];
  return record.sessions.flatMap((item) => {
    const session = asRecord(item);
    if (!session) return [];
    const weekday = typeof session.weekday === "number" ? Math.round(session.weekday) : Number.NaN;
    const nombre = typeof session.nombre === "string" ? session.nombre.trim() : "";
    const enfoque = typeof session.enfoque === "string" ? session.enfoque.trim() : "";
    const notas = typeof session.notas === "string" ? session.notas.trim() : "";
    const fromObjects = Array.isArray(session.exercises)
      ? session.exercises.flatMap((row) => {
          const exercise = asRecord(row);
          if (!exercise || typeof exercise.exercise_id !== "string" || !exercise.exercise_id.trim()) return [];
          const alternatives = Array.isArray(exercise.alternatives)
            ? exercise.alternatives.filter((id): id is string => typeof id === "string" && id.trim().length > 0)
            : [];
          return [{ exercise_id: exercise.exercise_id.trim(), alternatives }];
        })
      : [];
    const fromIds = Array.isArray(session.exercise_ids)
      ? session.exercise_ids
          .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
          .map((id) => ({ exercise_id: id.trim(), alternatives: [] as string[] }))
      : [];
    const exercises = fromObjects.length > 0 ? fromObjects : fromIds;
    if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return [];
    return [{ weekday, nombre, enfoque, notas, exercises }];
  });
}

export async function POST(request: Request) {
  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return Response.json({ error: "config" }, { status: 500 });
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const input = parseProgramRequest(body);
  if (!input) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const catalog = await loadExerciseCatalog();
  const pool = filterCatalog(catalog, input.lugar, input.equipo_casa, input.musculos);
  if (pool.length < 4) {
    return Response.json({ error: "no_exercises" }, { status: 400 });
  }

  const targets = dailyTargets(
    {
      pesoKg: input.peso_kg,
      alturaCm: input.altura_cm,
      edad: input.edad,
      sexo: input.sexo,
      diasEntreno: input.dias_entreno,
    },
    input.objetivo,
  );
  const trainDays = trainingWeekdays(input.dias_entreno);
  const restDays = restWeekdays(input.dias_entreno);
  const focuses = trainDays.map((weekday, index) => ({
    weekday,
    zones: sessionFocus(input.musculos, index, trainDays.length),
  }));

  const { error: profileError } = await supabase.from("perfil_entreno").upsert(
    {
      user_id: data.user.id,
      peso_kg: input.peso_kg,
      altura_cm: input.altura_cm,
      edad: input.edad,
      sexo: input.sexo,
      dias_entreno: input.dias_entreno,
      lugar: input.lugar,
      equipo_casa: input.equipo_casa,
      musculos: input.musculos,
      estilo: input.estilo,
      tomas: input.tomas,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (profileError) {
    const message = profileError.message.toLowerCase();
    if (message.includes("perfil_entreno") || message.includes("schema") || message.includes("column")) {
      return Response.json({ error: "schema" }, { status: 500 });
    }
  }

  const shortlist = shortlistCatalog(pool, input.locale);
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  const ai = apiKey && model ? new GoogleGenAI({ apiKey }) : null;
  let geminiSessions: ParsedSession[] = [];

  if (ai && model) {
    try {
      const text = await generateStructuredJson(
        ai,
        model,
        [
          {
            text: programPrompt(
              input.locale,
              input.objetivo,
              input.lugar,
              input.estilo,
              focuses.map((item) => ({
                weekday: item.weekday,
                focus: item.zones.join(", "),
              })),
              shortlist,
            ),
          },
        ],
        programResponseSchema,
      );
      geminiSessions = parseGeminiSessions(JSON.parse(text));
    } catch (error) {
      if (error instanceof IngestFailure && geminiSessions.length === 0) {
        console.error("generate-program gemini", error.detail.slice(0, 300));
      } else if (!(error instanceof IngestFailure)) {
        const message = error instanceof Error ? error.message : "";
        console.error("generate-program", message.slice(0, 500));
      }
    }
  }

  const used = new Set<string>();
  const sessions: ProgramSessionDraft[] = focuses.map((focus, index) => {
    const generated = geminiSessions.find((session) => session.weekday === focus.weekday);
    const preferred: Record<string, string[]> = {};
    for (const item of generated?.exercises ?? []) {
      preferred[item.exercise_id] = item.alternatives;
    }
    const exercises = generated
      ? validateSessionExercises(
          generated.exercises.map((item) => item.exercise_id),
          pool,
          input.objetivo,
          input.estilo,
          focus.zones,
          preferred,
        )
      : fallbackSessionExercises(pool, focus.zones, input.objetivo, input.estilo, used);
    for (const item of exercises) used.add(item.exercise_id);
    return {
      weekday: focus.weekday,
      nombre: generated?.nombre || sessionName(input.locale, focus.zones, index),
      notas: generated?.notas || fallbackSessionNotes(input.locale, input.estilo, focus.zones),
      enfoque: generated?.enfoque || sessionFocusLabel(input.locale, focus.zones),
      exercises,
    };
  });

  if (sessions.some((session) => session.exercises.length === 0)) {
    return Response.json({ error: "no_exercises" }, { status: 400 });
  }

  const trainMenu = await generateMenuForUser(
    supabase,
    data.user.id,
    input.locale,
    distributeMeals(targets.kcalEntreno, input.tomas),
  );
  if (trainMenu.error && trainMenu.status === 500) {
    return Response.json({ error: trainMenu.error }, { status: trainMenu.status });
  }

  const restMenu = await generateMenuForUser(
    supabase,
    data.user.id,
    input.locale,
    distributeMeals(targets.kcalDescanso, input.tomas),
  );
  if (restMenu.error && restMenu.status === 500) {
    return Response.json({ error: restMenu.error }, { status: restMenu.status });
  }

  const trainHasMeals = Object.values(trainMenu.menu.comidas).some((options) => (options ?? []).length > 0);
  const restHasMeals = Object.values(restMenu.menu.comidas).some((options) => (options ?? []).length > 0);
  if (!trainHasMeals || !restHasMeals) {
    return Response.json({ error: trainMenu.error ?? restMenu.error ?? "generate_failed" }, { status: 502 });
  }

  return Response.json({
    targets,
    sessions,
    restWeekdays: restDays,
    menuEntreno: trainMenu.menu,
    menuDescanso: restMenu.menu,
  });
}
