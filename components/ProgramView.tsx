"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GeneratePulse } from "@/components/GeneratePulse";
import { ProgramSessionBoard, type BoardExercise, type BoardSession } from "@/components/ProgramSessionBoard";
import {
  EmptyState,
  Field,
  FilterChip,
  MacroLine,
  ListSkeleton,
  PageHeader,
  Status,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  errorText,
  inputClass,
  mutedText,
} from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { weekDaysMonday } from "@/lib/dates";
import { notifyDataChanged } from "@/lib/events";
import { jobErrorCode, postJob } from "@/lib/poll-job";
import { formatNumber } from "@/lib/format";
import { exerciseMap, type Exercise } from "@/lib/gym";
import { gymCatalogLabel } from "@/lib/gym-labels";
import { dailyTargets } from "@/lib/nutrition";
import { asRecord, parseGymRoutineExercises, parsePlanes } from "@/lib/parse";
import {
  allowedHomeEquipment,
  filterCatalog,
  parseSavedProgram,
  parseTrainingProfile,
  parseTrainingZones,
  withAlternatives,
  type ProgramDraft,
  type ProgramSessionDraft,
  type SavedProgram,
  type TrainingProfile,
} from "@/lib/program";
import { parseNutrition } from "@/lib/social";
import { createClient } from "@/lib/supabase/client";
import {
  BODY_SEXES,
  HOME_EQUIPMENT,
  MEAL_COUNTS,
  NUTRITION_GOALS,
  TRAINING_DAYS,
  TRAINING_PLACES,
  TRAINING_STYLES,
  TRAINING_ZONES,
  isMealCount,
  mealsFromDistribution,
  type BodySex,
  type ComidaGuardada,
  type ComidasSeleccionadas,
  type HomeEquipment,
  type MealCount,
  type MealType,
  type MenuOption,
  type MenuResponse,
  type NutritionGoal,
  type PlanDiario,
  type TrainingDays,
  type TrainingPlace,
  type TrainingStyle,
  type TrainingZone,
} from "@/lib/types";

function toggleValue<T extends string>(list: T[], value: T) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

function comidaFromOption(option: MenuOption): ComidaGuardada {
  return {
    nombre: option.nombre,
    kcal: option.totales.kcal,
    proteinas: option.totales.proteinas,
    hidratos: option.totales.hidratos,
    grasas: option.totales.grasas,
    receta_id: option.id.startsWith("recipe:") ? option.id.slice("recipe:".length) : null,
    tiempo_min: option.tiempo_min,
    ingredientes: option.ingredientes,
  };
}

function firstSelections(menu: MenuResponse): Partial<Record<MealType, string>> {
  const selected: Partial<Record<MealType, string>> = {};
  for (const meal of menu.tomas) {
    const option = menu.comidas[meal]?.[0];
    if (option) selected[meal] = option.id;
  }
  return selected;
}

function mealsFromMenu(
  menu: MenuResponse,
  selected: Partial<Record<MealType, string>>,
): ComidasSeleccionadas | null {
  const comidas: ComidasSeleccionadas = {};
  for (const meal of menu.tomas) {
    const option = (menu.comidas[meal] ?? []).find((item) => item.id === selected[meal]);
    if (!option) return null;
    comidas[meal] = comidaFromOption(option);
  }
  return comidas;
}

function parseDraft(value: unknown): ProgramDraft | null {
  const record = asRecord(value);
  if (!record) return null;
  const targets = asRecord(record.targets);
  const menuEntreno = asRecord(record.menuEntreno);
  const menuDescanso = asRecord(record.menuDescanso);
  if (!targets || !menuEntreno || !menuDescanso || !Array.isArray(record.sessions)) return null;
  const sessions = record.sessions.flatMap((item) => {
    const session = asRecord(item);
    if (!session || !Array.isArray(session.exercises)) return [];
    const weekday = typeof session.weekday === "number" ? session.weekday : Number.NaN;
    const nombre = typeof session.nombre === "string" ? session.nombre : "";
    if (!Number.isInteger(weekday) || !nombre) return [];
    const exercises = session.exercises.flatMap((row) => {
      const exercise = asRecord(row);
      if (!exercise || typeof exercise.exercise_id !== "string") return [];
      const alternatives = Array.isArray(exercise.alternatives)
        ? exercise.alternatives.filter((id): id is string => typeof id === "string")
        : [];
      return [
        {
          exercise_id: exercise.exercise_id,
          series_objetivo: Number(exercise.series_objetivo) || 3,
          reps_objetivo: Number(exercise.reps_objetivo) || 10,
          peso_objetivo_kg: Number(exercise.peso_objetivo_kg) || 0,
          descanso_seg: Number(exercise.descanso_seg) || 90,
          alternatives,
        },
      ];
    });
    return [
      {
        weekday,
        nombre,
        notas: typeof session.notas === "string" ? session.notas : "",
        enfoque: typeof session.enfoque === "string" ? session.enfoque : "",
        exercises,
      } satisfies ProgramSessionDraft,
    ];
  });
  if (sessions.length === 0) return null;
  return {
    targets: {
      tmb: Number(targets.tmb) || 0,
      tdee: Number(targets.tdee) || 0,
      kcalEntreno: Number(targets.kcalEntreno) || 0,
      kcalDescanso: Number(targets.kcalDescanso) || 0,
      proteinas: Number(targets.proteinas) || 0,
      hidratosEntreno: Number(targets.hidratosEntreno) || 0,
      grasasEntreno: Number(targets.grasasEntreno) || 0,
      hidratosDescanso: Number(targets.hidratosDescanso) || 0,
      grasasDescanso: Number(targets.grasasDescanso) || 0,
    },
    sessions,
    restWeekdays: Array.isArray(record.restWeekdays)
      ? record.restWeekdays.filter((day): day is number => typeof day === "number")
      : [],
    menuEntreno: record.menuEntreno as MenuResponse,
    menuDescanso: record.menuDescanso as MenuResponse,
  };
}

function swapSessionExercise(
  session: BoardSession,
  exerciseId: string,
  replacementId: string,
  pool: Exercise[],
): BoardSession {
  const exercises = session.exercises.map((item) =>
    item.exercise_id === exerciseId ? { ...item, exercise_id: replacementId, alternatives: [] } : item,
  );
  return { ...session, exercises: withAlternatives(exercises, pool) };
}

export function ProgramView({ fecha, exercises }: { fecha: string; exercises: Exercise[] }) {
  const t = useTranslations("program");
  const profile = useTranslations("profile");
  const gym = useTranslations("gym");
  const mealsT = useTranslations("meals");
  const common = useTranslations("common");
  const locale = useLocale();
  const catalog = useMemo(() => exerciseMap(exercises), [exercises]);
  const week = useMemo(() => weekDaysMonday(fecha), [fecha]);

  const [step, setStep] = useState(1);
  const [peso, setPeso] = useState("");
  const [altura, setAltura] = useState("");
  const [edad, setEdad] = useState("");
  const [sexo, setSexo] = useState<BodySex | "">("");
  const [dias, setDias] = useState<TrainingDays>(3);
  const [objetivo, setObjetivo] = useState<NutritionGoal | "">("");
  const [estilo, setEstilo] = useState<TrainingStyle>("mixto");
  const [lugar, setLugar] = useState<TrainingPlace>("gimnasio");
  const [equipo, setEquipo] = useState<HomeEquipment[]>(["bodyweight"]);
  const [zonas, setZonas] = useState<TrainingZone[]>(["full body"]);
  const [tomas, setTomas] = useState<MealCount>(4);
  const [training, setTraining] = useState<TrainingProfile | null>(null);
  const [saved, setSaved] = useState<SavedProgram | null>(null);
  const [savedPlans, setSavedPlans] = useState<PlanDiario[]>([]);
  const [savedSessions, setSavedSessions] = useState<BoardSession[]>([]);
  const [draft, setDraft] = useState<ProgramDraft | null>(null);
  const [trainPick, setTrainPick] = useState<Partial<Record<MealType, string>>>({});
  const [restPick, setRestPick] = useState<Partial<Record<MealType, string>>>({});
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [editing, setEditing] = useState(false);

  const pool = useMemo(
    () => filterCatalog(exercises, lugar, equipo, zonas),
    [equipo, exercises, lugar, zonas],
  );

  const preview = useMemo(() => {
    const pesoKg = Number(peso.replace(",", "."));
    const alturaCm = Number(altura.replace(",", "."));
    const age = Number(edad);
    if (!sexo || !objetivo) return null;
    if (!Number.isFinite(pesoKg) || !Number.isFinite(alturaCm) || !Number.isInteger(age)) return null;
    return dailyTargets(
      { pesoKg, alturaCm, edad: age, sexo, diasEntreno: dias },
      objetivo,
    );
  }, [altura, dias, edad, objetivo, peso, sexo]);

  const load = useCallback(async () => {
    setLoading(true);
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setLoading(false);
      return;
    }
    const [nutritionResult, trainingResult, programResult] = await Promise.all([
      supabase.from("perfil_nutricion").select("user_id, objetivo, dieta, alergias, preferencias").eq("user_id", userId).maybeSingle(),
      supabase.from("perfil_entreno").select("*").eq("user_id", userId).maybeSingle(),
      supabase.from("programas").select("*").eq("user_id", userId).maybeSingle(),
    ]);
    const nutrition = parseNutrition(nutritionResult.data);
    if (nutrition) setObjetivo(nutrition.objetivo);
    const trainingRow = parseTrainingProfile(trainingResult.data);
    setTraining(trainingRow);
    if (trainingRow) {
      setPeso(String(trainingRow.peso_kg));
      setAltura(String(trainingRow.altura_cm));
      setEdad(String(trainingRow.edad));
      setSexo(trainingRow.sexo);
      setDias(trainingRow.dias_entreno);
      setLugar(trainingRow.lugar);
      setEquipo(trainingRow.equipo_casa);
      setZonas(trainingRow.musculos.length > 0 ? trainingRow.musculos : ["full body"]);
      setEstilo(trainingRow.estilo);
      setTomas(trainingRow.tomas);
    }
    const program = parseSavedProgram(programResult.data);
    setSaved(program);
    if (program) {
      const ids = [program.plan_entreno_id, program.plan_descanso_id].filter((id): id is string => Boolean(id));
      if (ids.length > 0) {
        const plansResult = await supabase.from("planes_diarios").select("*").in("id", ids);
        setSavedPlans(parsePlanes(plansResult.data));
      } else {
        setSavedPlans([]);
      }
      const routineIds = program.split
        .map((slot) => slot.routine_id)
        .filter((id): id is string => Boolean(id));
      if (routineIds.length > 0) {
        const itemsResult = await supabase.from("rutina_ejercicios").select("*").in("rutina_id", routineIds).order("orden");
        const items = parseGymRoutineExercises(itemsResult.data);
        const savedPool = filterCatalog(
          exercises,
          program.lugar,
          trainingRow?.equipo_casa ?? ["bodyweight"],
          trainingRow?.musculos ?? ["full body"],
        );
        setSavedSessions(
          program.split
            .filter((slot) => !slot.rest && slot.routine_id)
            .map((slot) => {
              const sessionExercises = items
                .filter((item) => item.rutina_id === slot.routine_id)
                .sort((left, right) => left.orden - right.orden)
                .map((item) => ({
                  rowId: item.id,
                  exercise_id: item.exercise_id,
                  series_objetivo: item.series_objetivo,
                  reps_objetivo: item.reps_objetivo,
                  peso_objetivo_kg: item.peso_objetivo_kg,
                  descanso_seg: item.descanso_seg,
                  alternatives: [] as string[],
                }));
              return {
                weekday: slot.weekday,
                nombre: slot.session_name,
                notas: slot.session_notes,
                enfoque: slot.enfoque,
                routineId: slot.routine_id,
                exercises: withAlternatives(sessionExercises, savedPool),
              };
            }),
        );
      } else {
        setSavedSessions([]);
      }
      setEditing(false);
    } else {
      setSavedSessions([]);
      setEditing(true);
    }
    setError("");
    setLoading(false);
  }, [exercises]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  function generateError(code: string | undefined) {
    if (code === "schema") return t("schema");
    if (code === "busy") return t("busy");
    if (code === "config") return t("config");
    if (code === "no_exercises") return t("noExercises");
    if (code === "invalid") return t("invalid");
    if (code === "unauthorized") return common("error");
    return t("generateFailed");
  }

  function validateStep(current: number) {
    if (current === 1) {
      const pesoKg = Number(peso.replace(",", "."));
      const alturaCm = Number(altura.replace(",", "."));
      const age = Number(edad);
      if (!sexo || !Number.isFinite(pesoKg) || !Number.isFinite(alturaCm) || !Number.isInteger(age)) {
        return t("needBody");
      }
      if (pesoKg < 30 || pesoKg > 300 || alturaCm < 120 || alturaCm > 230 || age < 14 || age > 90) {
        return t("invalidBody");
      }
    }
    if (current === 2 && !objetivo) return t("needGoal");
    if (current === 4 && lugar !== "gimnasio" && equipo.length === 0) return t("needEquipment");
    if (current === 5 && zonas.length === 0) return t("needZones");
    return "";
  }

  async function generate() {
    const problem = [1, 2, 4, 5].map(validateStep).find(Boolean);
    if (problem || !objetivo || !sexo) {
      setError(problem || t("invalid"));
      return;
    }
    setGenerating(true);
    setError("");
    setStatus("");
    try {
      const body = (await postJob(
        "/api/generate-program",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locale: locale === "en" ? "en" : "es",
            objetivo,
            peso_kg: Number(peso.replace(",", ".")),
            altura_cm: Number(altura.replace(",", ".")),
            edad: Number(edad),
            sexo,
            dias_entreno: dias,
            lugar,
            equipo_casa: allowedHomeEquipment(equipo),
            musculos: parseTrainingZones(zonas),
            estilo,
            tomas,
          }),
          signal: AbortSignal.timeout(300_000),
        },
        300_000,
      )) as ProgramDraft & { error?: string };
      if (body.error) {
        setError(generateError(body.error));
        return;
      }
      const parsed = parseDraft(body);
      if (!parsed) {
        setError(t("generateFailed"));
        return;
      }
      setDraft(parsed);
      setTrainPick(firstSelections(parsed.menuEntreno));
      setRestPick(firstSelections(parsed.menuDescanso));
      notifyDataChanged();
    } catch (error) {
      const code = jobErrorCode(error);
      setError(code === "network" ? t("network") : generateError(code));
    } finally {
      setGenerating(false);
    }
  }

  function updateDraftSession(weekday: number, patch: Partial<BoardSession>) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        sessions: current.sessions.map((session) =>
          session.weekday === weekday ? { ...session, ...patch, exercises: patch.exercises ?? session.exercises } : session,
        ),
      };
    });
  }

  function swapDraftExercise(weekday: number, exerciseId: string, replacementId: string) {
    setDraft((current) => {
      if (!current) return current;
      return {
        ...current,
        sessions: current.sessions.map((session) =>
          session.weekday === weekday ? swapSessionExercise(session, exerciseId, replacementId, pool) : session,
        ),
      };
    });
  }

  async function persistSavedSplit(sessions: BoardSession[]) {
    if (!saved) return;
    const split = saved.split.map((slot) => {
      const session = sessions.find((item) => item.weekday === slot.weekday);
      if (!session || slot.rest) return slot;
      return {
        ...slot,
        session_name: session.nombre,
        session_notes: session.notas,
        enfoque: session.enfoque,
      };
    });
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase
      .from("programas")
      .update({ split, updated_at: new Date().toISOString() })
      .eq("id", saved.id)
      .eq("user_id", data.user.id);
    setSaved({ ...saved, split });
  }

  async function persistSavedExercise(exercise: BoardExercise) {
    if (!exercise.rowId) return;
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("rutina_ejercicios")
      .update({
        exercise_id: exercise.exercise_id,
        series_objetivo: exercise.series_objetivo,
        reps_objetivo: exercise.reps_objetivo,
        peso_objetivo_kg: exercise.peso_objetivo_kg,
        descanso_seg: exercise.descanso_seg,
      })
      .eq("id", exercise.rowId)
      .eq("user_id", (await supabase.auth.getUser()).data.user?.id ?? "");
    if (updateError) setError(common("error"));
  }

  async function persistSavedSession(session: BoardSession) {
    if (!session.routineId) return;
    const supabase = createClient();
    const { error: updateError } = await supabase
      .from("rutinas_gym")
      .update({ nombre: session.nombre, updated_at: new Date().toISOString() })
      .eq("id", session.routineId)
      .eq("user_id", (await supabase.auth.getUser()).data.user?.id ?? "");
    if (updateError) {
      setError(common("error"));
      return;
    }
    await persistSavedSplit(
      savedSessions.map((item) => (item.weekday === session.weekday ? session : item)),
    );
  }

  function updateSavedSession(weekday: number, patch: Partial<BoardSession>) {
    setSavedSessions((current) =>
      current.map((session) =>
        session.weekday === weekday ? { ...session, ...patch, exercises: patch.exercises ?? session.exercises } : session,
      ),
    );
  }

  async function swapSavedExercise(weekday: number, exerciseId: string, replacementId: string) {
    const session = savedSessions.find((item) => item.weekday === weekday);
    if (!session) return;
    const savedPool = filterCatalog(
      exercises,
      saved?.lugar ?? lugar,
      training?.equipo_casa ?? equipo,
      training?.musculos ?? zonas,
    );
    const next = swapSessionExercise(session, exerciseId, replacementId, savedPool);
    const swapped = next.exercises.find((item) => item.exercise_id === replacementId);
    setSavedSessions((current) => current.map((item) => (item.weekday === weekday ? next : item)));
    if (swapped) await persistSavedExercise(swapped);
  }

  async function saveProgram() {
    if (!draft || !objetivo) return;
    const trainMeals = mealsFromMenu(draft.menuEntreno, trainPick);
    const restMeals = mealsFromMenu(draft.menuDescanso, restPick);
    if (!trainMeals || !restMeals) {
      setError(t("needMeals"));
      return;
    }
    setSaving(true);
    setError("");
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setSaving(false);
      return;
    }

    const split = [];
    for (const session of draft.sessions) {
      const { data: routine, error: routineError } = await supabase
        .from("rutinas_gym")
        .insert({ user_id: userId, nombre: session.nombre })
        .select("id")
        .single();
      if (routineError || !routine) {
        setSaving(false);
        setError(t("schema"));
        return;
      }
      const rows = session.exercises.map((exercise, index) => ({
        rutina_id: routine.id,
        user_id: userId,
        exercise_id: exercise.exercise_id,
        orden: index,
        series_objetivo: exercise.series_objetivo,
        reps_objetivo: exercise.reps_objetivo,
        peso_objetivo_kg: exercise.peso_objetivo_kg,
        descanso_seg: exercise.descanso_seg,
      }));
      const { error: exerciseError } = await supabase.from("rutina_ejercicios").insert(rows);
      if (exerciseError) {
        setSaving(false);
        setError(common("error"));
        return;
      }
      split.push({
        weekday: session.weekday,
        rest: false,
        routine_id: routine.id as string,
        session_name: session.nombre,
        session_notes: session.notas,
        enfoque: session.enfoque,
      });
    }
    for (const weekday of draft.restWeekdays) {
      split.push({
        weekday,
        rest: true,
        routine_id: null,
        session_name: "",
        session_notes: "",
        enfoque: "",
      });
    }
    split.sort((a, b) => a.weekday - b.weekday);

    const trainPlan = await supabase
      .from("planes_diarios")
      .insert({
        user_id: userId,
        nombre: t("trainPlanName"),
        objetivo_kcal: draft.menuEntreno.total,
        distribucion_kcal: draft.menuEntreno.distribucion,
        comidas_seleccionadas: trainMeals,
      })
      .select("id")
      .single();
    const restPlan = await supabase
      .from("planes_diarios")
      .insert({
        user_id: userId,
        nombre: t("restPlanName"),
        objetivo_kcal: draft.menuDescanso.total,
        distribucion_kcal: draft.menuDescanso.distribucion,
        comidas_seleccionadas: restMeals,
      })
      .select("id")
      .single();
    if (trainPlan.error || restPlan.error || !trainPlan.data || !restPlan.data) {
      setSaving(false);
      setError(t("schema"));
      return;
    }

    for (const [index, day] of week.entries()) {
      const train = split.find((item) => item.weekday === index && !item.rest);
      const planId = train ? trainPlan.data.id : restPlan.data.id;
      const { error: weekError } = await supabase.from("planes_semana").upsert(
        { user_id: userId, fecha: day, plan_id: planId },
        { onConflict: "user_id,fecha" },
      );
      if (weekError) {
        setSaving(false);
        setError(common("error"));
        return;
      }
    }

    const { error: programError } = await supabase.from("programas").upsert(
      {
        user_id: userId,
        nombre: t("defaultName"),
        objetivo,
        lugar,
        estilo,
        kcal_entreno: draft.targets.kcalEntreno,
        kcal_descanso: draft.targets.kcalDescanso,
        proteinas_g: draft.targets.proteinas,
        hidratos_g: draft.targets.hidratosEntreno,
        grasas_g: draft.targets.grasasEntreno,
        split,
        plan_entreno_id: trainPlan.data.id,
        plan_descanso_id: restPlan.data.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    setSaving(false);
    if (programError) {
      setError(t("schema"));
      return;
    }
    setDraft(null);
    setStatus(t("saved"));
    notifyDataChanged();
    await load();
  }

  function zoneLabel(zone: TrainingZone) {
    if (zone === "full body") return t("zoneFullBody");
    return gymCatalogLabel(gym, "bodyParts", zone);
  }

  if (loading) {
    return <ListSkeleton label={common("loading")} />;
  }

  if (saved && !editing && !draft) {
    const trainPlan = savedPlans.find((plan) => plan.id === saved.plan_entreno_id) ?? null;
    const restPlan = savedPlans.find((plan) => plan.id === saved.plan_descanso_id) ?? null;
    const restDays = saved.split.filter((slot) => slot.rest).map((slot) => slot.weekday);
    return (
      <div className="min-w-0">
        <PageHeader
          title={t("title")}
          subtitle={t("subtitle")}
          action={
            <button type="button" className={buttonPrimary} onClick={() => setEditing(true)}>
              {t("regenerate")}
            </button>
          }
        />
        <Status>{status}</Status>
        {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
        <p className={`mb-4 text-sm ${mutedText}`}>{t("disclaimer")}</p>
        <section className={`${cardClass} mb-4`}>
          <p className="font-display text-2xl font-bold">{saved.nombre}</p>
          <p className="mt-2 text-sm text-muted">
            {profile(`goal_${saved.objetivo}`)} · {t(`place_${saved.lugar}`)} · {t(`style_${saved.estilo}`)}
          </p>
          <div className="mt-4">
            <MacroLine
              kcal={saved.kcal_entreno}
              proteinas={saved.proteinas_g}
              hidratos={saved.hidratos_g}
              grasas={saved.grasas_g}
            />
          </div>
          <p className="mt-2 text-sm text-muted">
            {t("restKcal", { kcal: formatNumber(saved.kcal_descanso, locale) })}
          </p>
          {trainPlan || restPlan ? (
            <p className="mt-2 text-sm text-muted">
              {trainPlan ? `${trainPlan.nombre} · ${formatNumber(trainPlan.objetivo_kcal, locale)} ${common("kcal")}` : ""}
              {trainPlan && restPlan ? " · " : ""}
              {restPlan ? `${restPlan.nombre} · ${formatNumber(restPlan.objetivo_kcal, locale)} ${common("kcal")}` : ""}
            </p>
          ) : null}
          <Link href="/plan-diario" className={`${buttonSecondary} mt-4`}>
            {t("openPlan")}
          </Link>
        </section>
        <ProgramSessionBoard
          week={week}
          fecha={fecha}
          sessions={savedSessions}
          restWeekdays={restDays}
          catalog={catalog}
          pool={filterCatalog(
            exercises,
            saved.lugar,
            training?.equipo_casa ?? ["bodyweight"],
            training?.musculos ?? ["full body"],
          )}
          onChangeSession={updateSavedSession}
          onSwap={(weekday, exerciseId, replacementId) => {
            void swapSavedExercise(weekday, exerciseId, replacementId);
          }}
          onPersistExercise={(_weekday, exercise) => {
            void persistSavedExercise(exercise);
          }}
          onPersistSession={(session) => {
            void persistSavedSession(session);
          }}
          startHref={(routineId) => `/gym/workout/${routineId}`}
        />
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <p className={`mb-4 text-sm ${mutedText}`}>{t("disclaimer")}</p>
      <Status>{status}</Status>
      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}

      {generating ? (
        <div className={`${cardClass} mb-4`}>
          <GeneratePulse label={t("generating")} />
          <p className="mt-3 text-sm text-muted">{t("generatingHint")}</p>
        </div>
      ) : null}

      {!draft ? (
        <div className={`${cardClass} flex flex-col gap-4`}>
          <p className="text-sm font-semibold text-muted">{t("stepOf", { current: step, total: 6 })}</p>
          {step === 1 ? (
            <>
              <Field label={t("weight")}>
                <input className={inputClass} inputMode="decimal" value={peso} onChange={(event) => setPeso(event.target.value)} />
              </Field>
              <Field label={t("height")}>
                <input className={inputClass} inputMode="decimal" value={altura} onChange={(event) => setAltura(event.target.value)} />
              </Field>
              <Field label={t("age")}>
                <input className={inputClass} inputMode="numeric" value={edad} onChange={(event) => setEdad(event.target.value)} />
              </Field>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{t("sex")}</legend>
                <div className="flex flex-wrap gap-2">
                  {BODY_SEXES.map((item) => (
                    <FilterChip key={item} active={sexo === item} label={t(`sex_${item}`)} onClick={() => setSexo(item)} />
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{t("days")}</legend>
                <div className="flex flex-wrap gap-2">
                  {TRAINING_DAYS.map((item) => (
                    <FilterChip key={item} active={dias === item} label={t("daysValue", { count: item })} onClick={() => setDias(item)} />
                  ))}
                </div>
              </fieldset>
            </>
          ) : null}
          {step === 2 ? (
            <>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{profile("goal")}</legend>
                <div className="flex flex-wrap gap-2">
                  {NUTRITION_GOALS.map((item) => (
                    <FilterChip
                      key={item}
                      active={objetivo === item}
                      label={profile(`goal_${item}`)}
                      onClick={() => setObjetivo(item)}
                    />
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{t("style")}</legend>
                <p className="mb-2 text-sm text-muted">{t("styleHint")}</p>
                <div className="flex flex-wrap gap-2">
                  {TRAINING_STYLES.map((item) => (
                    <FilterChip
                      key={item}
                      active={estilo === item}
                      label={t(`style_${item}`)}
                      onClick={() => setEstilo(item)}
                    />
                  ))}
                </div>
              </fieldset>
            </>
          ) : null}
          {step === 3 ? (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">{t("place")}</legend>
              <div className="flex flex-wrap gap-2">
                {TRAINING_PLACES.map((item) => (
                  <FilterChip key={item} active={lugar === item} label={t(`place_${item}`)} onClick={() => setLugar(item)} />
                ))}
              </div>
            </fieldset>
          ) : null}
          {step === 4 ? (
            lugar === "gimnasio" ? (
              <p className={mutedText}>{t("gymEquipmentHint")}</p>
            ) : (
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{t("homeEquipment")}</legend>
                <p className="mb-2 text-sm text-muted">{t("homeEquipmentHint")}</p>
                <div className="flex flex-wrap gap-2">
                  {HOME_EQUIPMENT.map((item) => (
                    <FilterChip
                      key={item}
                      active={equipo.includes(item) || item === "bodyweight"}
                      label={gymCatalogLabel(gym, "equipments", item)}
                      onClick={() => {
                        if (item === "bodyweight") return;
                        setEquipo((current) => allowedHomeEquipment(toggleValue(current, item)));
                      }}
                    />
                  ))}
                </div>
              </fieldset>
            )
          ) : null}
          {step === 5 ? (
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">{t("zones")}</legend>
              <div className="flex flex-wrap gap-2">
                {TRAINING_ZONES.map((item) => (
                  <FilterChip
                    key={item}
                    active={zonas.includes(item)}
                    label={zoneLabel(item)}
                    onClick={() =>
                      setZonas((current) => {
                        if (item === "full body") return ["full body"];
                        const next = toggleValue(
                          current.filter((zone) => zone !== "full body"),
                          item,
                        );
                        return next.length > 0 ? next : ["full body"];
                      })
                    }
                  />
                ))}
              </div>
            </fieldset>
          ) : null}
          {step === 6 ? (
            <>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{t("meals")}</legend>
                <div className="flex flex-wrap gap-2">
                  {MEAL_COUNTS.map((item) => (
                    <FilterChip
                      key={item}
                      active={tomas === item}
                      label={t("mealsValue", { count: item })}
                      onClick={() => {
                        if (isMealCount(item)) setTomas(item);
                      }}
                    />
                  ))}
                </div>
              </fieldset>
              {preview ? (
                <div className="rounded-2xl bg-background px-3 py-3">
                  <p className="text-sm font-semibold">{t("previewTitle")}</p>
                  <p className="mt-1 text-sm text-muted">
                    {t("previewKcal", {
                      train: formatNumber(preview.kcalEntreno, locale),
                      rest: formatNumber(preview.kcalDescanso, locale),
                    })}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {t("previewProtein", { grams: formatNumber(preview.proteinas, locale, 1) })}
                  </p>
                </div>
              ) : null}
            </>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row">
            {step > 1 ? (
              <button type="button" className={`${buttonSecondary} sm:flex-1`} onClick={() => setStep((current) => current - 1)}>
                {t("back")}
              </button>
            ) : saved ? (
              <button type="button" className={`${buttonSecondary} sm:flex-1`} onClick={() => setEditing(false)}>
                {t("cancelEdit")}
              </button>
            ) : null}
            {step < 6 ? (
              <button
                type="button"
                className={`${buttonPrimary} sm:flex-1`}
                onClick={() => {
                  const problem = validateStep(step);
                  if (problem) {
                    setError(problem);
                    return;
                  }
                  setError("");
                  setStep((current) => current + 1);
                }}
              >
                {t("next")}
              </button>
            ) : (
              <button type="button" className={`${buttonPrimary} sm:flex-1`} disabled={generating} onClick={() => void generate()}>
                {t("generate")}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <section className={cardClass}>
            <p className="font-display text-2xl font-bold">{t("reviewTitle")}</p>
            <p className="mt-2 text-sm text-muted">{t("reviewHint")}</p>
            <p className="mt-2 text-sm text-muted">
              {t("previewKcal", {
                train: formatNumber(draft.targets.kcalEntreno, locale),
                rest: formatNumber(draft.targets.kcalDescanso, locale),
              })}
            </p>
            <div className="mt-3">
              <MacroLine
                kcal={draft.targets.kcalEntreno}
                proteinas={draft.targets.proteinas}
                hidratos={draft.targets.hidratosEntreno}
                grasas={draft.targets.grasasEntreno}
              />
            </div>
          </section>
          <ProgramSessionBoard
            week={week}
            fecha={fecha}
            sessions={draft.sessions}
            restWeekdays={draft.restWeekdays}
            catalog={catalog}
            pool={pool}
            onChangeSession={updateDraftSession}
            onSwap={swapDraftExercise}
          />
          <MenuPicker
            title={t("trainMenu")}
            menu={draft.menuEntreno}
            selected={trainPick}
            mealsT={mealsT}
            selectLabel={t("chooseMeal")}
            onSelect={(meal, id) => setTrainPick((current) => ({ ...current, [meal]: id }))}
          />
          <MenuPicker
            title={t("restMenu")}
            menu={draft.menuDescanso}
            selected={restPick}
            mealsT={mealsT}
            selectLabel={t("chooseMeal")}
            onSelect={(meal, id) => setRestPick((current) => ({ ...current, [meal]: id }))}
          />
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" className={`${buttonSecondary} sm:flex-1`} disabled={generating} onClick={() => void generate()}>
              {t("regenerate")}
            </button>
            <button type="button" className={`${buttonPrimary} sm:flex-1`} disabled={saving} onClick={() => void saveProgram()}>
              {saving ? t("saving") : t("save")}
            </button>
          </div>
        </div>
      )}
      {!draft && !saved ? <EmptyState>{t("empty")}</EmptyState> : null}
    </div>
  );
}

function MenuPicker({
  title,
  menu,
  selected,
  mealsT,
  selectLabel,
  onSelect,
}: {
  title: string;
  menu: MenuResponse;
  selected: Partial<Record<MealType, string>>;
  mealsT: ReturnType<typeof useTranslations>;
  selectLabel: string;
  onSelect: (meal: MealType, id: string) => void;
}) {
  const meals = mealsFromDistribution(menu.distribucion);
  return (
    <section className={cardClass}>
      <p className="font-display text-2xl font-bold">{title}</p>
      <div className="mt-3 grid gap-4">
        {meals.map((meal) => (
          <div key={meal}>
            <p className="mb-2 text-sm font-semibold">{mealsT(meal)}</p>
            <div className="grid gap-2">
              {(menu.comidas[meal] ?? []).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`rounded-2xl border px-3 py-3 text-left ${
                    selected[meal] === option.id ? "border-lime bg-lime/15" : "border-line bg-background"
                  }`}
                  onClick={() => onSelect(meal, option.id)}
                >
                  <span className="block font-semibold">{option.nombre}</span>
                  <span className="mt-1 block text-sm text-muted">
                    {option.totales.kcal} kcal · {selectLabel}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
