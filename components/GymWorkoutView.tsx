"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  EmptyState,
  Field,
  PageHeader,
  Status,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  inputClass,
  mutedText,
} from "@/components/ui";
import { ExerciseGif } from "@/components/ExerciseGif";
import { useRouter } from "@/i18n/navigation";
import {
  exerciseName,
  formatDuration,
  parseDecimal,
  parseNonNegativeInt,
  workoutVolume,
  type Exercise,
  type GymRoutine,
  type GymRoutineExercise,
  type WorkoutExerciseDraft,
} from "@/lib/gym";
import { parseGymRoutine, parseGymRoutineExercises } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import { isLocale } from "@/lib/types";

type SessionState = {
  startedAt: number;
  exerciseIndex: number;
  restLeft: number;
  restRunning: boolean;
  showGif: boolean;
  drafts: WorkoutExerciseDraft[];
};

function storageKey(routineId: string) {
  return `kcalio:gym-workout:${routineId}`;
}

function buildDrafts(items: GymRoutineExercise[]): WorkoutExerciseDraft[] {
  return items.map((item) => ({
    exercise_id: item.exercise_id,
    descanso_seg: item.descanso_seg,
    sets: Array.from({ length: item.series_objetivo }, (_, index) => ({
      serie_num: index + 1,
      peso_kg: String(item.peso_objetivo_kg),
      reps: String(item.reps_objetivo),
      completada: false,
    })),
  }));
}

export function GymWorkoutView({
  routineId,
  exercises,
}: {
  routineId: string;
  exercises: Exercise[];
}) {
  const t = useTranslations("gym");
  const common = useTranslations("common");
  const localeRaw = useLocale();
  const locale = isLocale(localeRaw) ? localeRaw : "es";
  const router = useRouter();
  const catalog = useMemo(() => new Map(exercises.map((exercise) => [exercise.id, exercise])), [exercises]);
  const [routine, setRoutine] = useState<GymRoutine | null>(null);
  const [items, setItems] = useState<GymRoutineExercise[]>([]);
  const [session, setSession] = useState<SessionState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [routineResult, itemsResult] = await Promise.all([
      supabase.from("rutinas_gym").select("*").eq("id", routineId).maybeSingle(),
      supabase.from("rutina_ejercicios").select("*").eq("rutina_id", routineId).order("orden"),
    ]);
    if (routineResult.error || itemsResult.error) {
      setError(common("error"));
      setLoading(false);
      return;
    }
    const parsedRoutine = parseGymRoutine(routineResult.data);
    const parsedItems = parseGymRoutineExercises(itemsResult.data);
    if (!parsedRoutine) {
      setError(common("error"));
      setLoading(false);
      return;
    }
    setRoutine(parsedRoutine);
    setItems(parsedItems);
    const raw = window.sessionStorage.getItem(storageKey(routineId));
    if (raw) {
      try {
        const saved = JSON.parse(raw) as SessionState;
        if (saved?.drafts?.length) setSession(saved);
        else {
          setSession({
            startedAt: Date.now(),
            exerciseIndex: 0,
            restLeft: 0,
            restRunning: false,
            showGif: false,
            drafts: buildDrafts(parsedItems),
          });
        }
      } catch {
        setSession({
          startedAt: Date.now(),
          exerciseIndex: 0,
          restLeft: 0,
          restRunning: false,
          showGif: false,
          drafts: buildDrafts(parsedItems),
        });
      }
    } else {
      setSession({
        startedAt: Date.now(),
        exerciseIndex: 0,
        restLeft: 0,
        restRunning: false,
        showGif: false,
        drafts: buildDrafts(parsedItems),
      });
    }
    setError("");
    setLoading(false);
  }, [common, routineId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!session) return;
    window.sessionStorage.setItem(storageKey(routineId), JSON.stringify(session));
  }, [routineId, session]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!session?.restRunning) return;
    const timer = window.setInterval(() => {
      setSession((current) => {
        if (!current?.restRunning) return current;
        if (current.restLeft <= 1) return { ...current, restLeft: 0, restRunning: false };
        return { ...current, restLeft: current.restLeft - 1 };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [session?.restRunning]);

  const currentItem = items[session?.exerciseIndex ?? 0];
  const currentDraft = session?.drafts[session.exerciseIndex];
  const currentExercise = currentItem ? catalog.get(currentItem.exercise_id) : undefined;
  const elapsed = session ? Math.floor((now - session.startedAt) / 1000) : 0;

  function updateDraft(patch: Partial<WorkoutExerciseDraft> | ((draft: WorkoutExerciseDraft) => WorkoutExerciseDraft)) {
    setSession((current) => {
      if (!current) return current;
      const drafts = current.drafts.map((draft, index) => {
        if (index !== current.exerciseIndex) return draft;
        return typeof patch === "function" ? patch(draft) : { ...draft, ...patch };
      });
      return { ...current, drafts };
    });
  }

  function toggleSet(setIndex: number) {
    if (!currentItem || !currentDraft) return;
    const nextCompleted = !currentDraft.sets[setIndex]?.completada;
    setSession((current) => {
      if (!current) return current;
      const drafts = current.drafts.map((draft, index) => {
        if (index !== current.exerciseIndex) return draft;
        return {
          ...draft,
          sets: draft.sets.map((set, inner) => (inner === setIndex ? { ...set, completada: nextCompleted } : set)),
        };
      });
      if (!nextCompleted) return { ...current, drafts };
      return {
        ...current,
        drafts,
        restLeft: currentItem.descanso_seg,
        restRunning: currentItem.descanso_seg > 0,
      };
    });
  }

  async function finishWorkout() {
    if (!session || !routine) return;
    if (!window.confirm(t("finishConfirm"))) return;
    const completed = session.drafts.flatMap((draft, exerciseIndex) =>
      draft.sets.flatMap((set) => {
        if (!set.completada) return [];
        const peso = parseDecimal(set.peso_kg);
        const reps = parseNonNegativeInt(set.reps);
        if (peso == null || reps == null) return [];
        return [{ exerciseIndex, draft, set, peso, reps }];
      }),
    );
    if (completed.length === 0) {
      setError(t("needCompletedSet"));
      return;
    }
    setSaving(true);
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setError(common("error"));
      setSaving(false);
      return;
    }
    const volume = workoutVolume(
      completed.map((row) => ({ peso_kg: row.peso, reps: row.reps, completada: true })),
    );
    const finishedAt = new Date().toISOString();
    const { data: workout, error: insertError } = await supabase
      .from("entrenamientos_gym")
      .insert({
        user_id: userId,
        rutina_id: routine.id,
        nombre: routine.nombre,
        iniciado_at: new Date(session.startedAt).toISOString(),
        finalizado_at: finishedAt,
        duracion_seg: elapsed,
        volumen_total: volume,
      })
      .select("id")
      .single();
    if (insertError || !workout) {
      setError(insertError?.message.includes("entrenamientos_gym") ? t("missingTables") : common("error"));
      setSaving(false);
      return;
    }
    const { error: setsError } = await supabase.from("entrenamiento_series").insert(
      completed.map((row) => ({
        entrenamiento_id: workout.id,
        user_id: userId,
        exercise_id: row.draft.exercise_id,
        orden_ejercicio: row.exerciseIndex,
        serie_num: row.set.serie_num,
        peso_kg: row.peso,
        reps: row.reps,
        completada: true,
      })),
    );
    if (setsError) {
      setError(common("error"));
      setSaving(false);
      return;
    }
    window.sessionStorage.removeItem(storageKey(routineId));
    setStatus(t("workoutSaved"));
    router.push("/gym/history");
  }

  if (loading) return <p className={mutedText}>{common("loading")}</p>;
  if (!routine || !session) return <EmptyState>{error || common("error")}</EmptyState>;
  if (items.length === 0) return <EmptyState>{t("emptyRoutine")}</EmptyState>;

  return (
    <div className="min-w-0 pb-8">
      <PageHeader title={routine.nombre} subtitle={t("workoutTitle")} />
      <Status>{status}</Status>
      {error ? <p className="mb-4 text-sm font-medium text-danger">{error}</p> : null}

      <div className={`${cardClass} mb-4 flex items-center justify-between gap-3`}>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t("elapsed")}</p>
          <p className="font-display text-4xl font-bold leading-none">{formatDuration(elapsed)}</p>
        </div>
        <p className="text-sm text-muted">
          {t("exerciseOf", { current: session.exerciseIndex + 1, total: items.length })}
        </p>
      </div>

      {session.restRunning || session.restLeft > 0 ? (
        <div className={`${cardClass} mb-4`}>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t("restTimer")}</p>
          <p className="mt-1 font-display text-5xl font-bold leading-none">{formatDuration(session.restLeft)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              className={buttonSecondary}
              onClick={() => setSession((current) => (current ? { ...current, restLeft: current.restLeft + 15, restRunning: true } : current))}
            >
              {t("plus15")}
            </button>
            <button
              type="button"
              className={buttonSecondary}
              onClick={() =>
                setSession((current) =>
                  current
                    ? { ...current, restLeft: Math.max(0, current.restLeft - 15), restRunning: current.restLeft > 15 }
                    : current,
                )
              }
            >
              {t("minus15")}
            </button>
            <button
              type="button"
              className={buttonPrimary}
              onClick={() => setSession((current) => (current ? { ...current, restLeft: 0, restRunning: false } : current))}
            >
              {t("skipRest")}
            </button>
          </div>
        </div>
      ) : null}

      {currentItem && currentDraft ? (
        <section className={cardClass}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words font-display text-3xl font-bold capitalize leading-tight">
                {currentExercise ? exerciseName(currentExercise, locale) : currentItem.exercise_id}
              </h2>
              <p className="mt-1 text-sm text-muted">
                {t("targetHint", {
                  sets: currentItem.series_objetivo,
                  reps: currentItem.reps_objetivo,
                  weight: currentItem.peso_objetivo_kg,
                  rest: currentItem.descanso_seg,
                })}
              </p>
            </div>
            {currentExercise ? (
              <button
                type="button"
                className={buttonSecondary}
                onClick={() => setSession((current) => (current ? { ...current, showGif: !current.showGif } : current))}
              >
                {session.showGif ? t("hideGif") : t("showGif")}
              </button>
            ) : null}
          </div>
          {session.showGif && currentExercise ? (
            <ExerciseGif
              src={currentExercise.gif}
              alt={exerciseName(currentExercise, locale)}
              className="mt-3 max-h-48 w-full rounded-2xl bg-background object-contain"
            />
          ) : currentExercise ? (
            <ExerciseGif
              src={currentExercise.gif}
              alt=""
              className="mt-3 h-16 w-16 rounded-2xl bg-background object-contain"
            />
          ) : null}

          <ul className="mt-4 grid gap-3">
            {currentDraft.sets.map((set, setIndex) => (
              <li key={set.serie_num} className="rounded-2xl border border-line bg-background p-3">
                <label className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-lime"
                    checked={set.completada}
                    onChange={() => toggleSet(setIndex)}
                  />
                  <span className="font-semibold">{t("setLabel", { n: set.serie_num })}</span>
                  <span className="text-sm text-muted">{t("markSet")}</span>
                </label>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Field label={t("realWeight")}>
                    <input
                      className={inputClass}
                      inputMode="decimal"
                      value={set.peso_kg}
                      onChange={(event) =>
                        updateDraft((draft) => ({
                          ...draft,
                          sets: draft.sets.map((item, index) =>
                            index === setIndex ? { ...item, peso_kg: event.target.value } : item,
                          ),
                        }))
                      }
                    />
                  </Field>
                  <Field label={t("realReps")}>
                    <input
                      className={inputClass}
                      inputMode="numeric"
                      value={set.reps}
                      onChange={(event) =>
                        updateDraft((draft) => ({
                          ...draft,
                          sets: draft.sets.map((item, index) =>
                            index === setIndex ? { ...item, reps: event.target.value } : item,
                          ),
                        }))
                      }
                    />
                  </Field>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          className={buttonSecondary}
          disabled={session.exerciseIndex === 0}
          onClick={() =>
            setSession((current) =>
              current ? { ...current, exerciseIndex: Math.max(0, current.exerciseIndex - 1), showGif: false } : current,
            )
          }
        >
          {t("prevExercise")}
        </button>
        <button
          type="button"
          className={buttonSecondary}
          disabled={session.exerciseIndex >= items.length - 1}
          onClick={() =>
            setSession((current) =>
              current
                ? { ...current, exerciseIndex: Math.min(items.length - 1, current.exerciseIndex + 1), showGif: false }
                : current,
            )
          }
        >
          {t("nextExercise")}
        </button>
      </div>
      <button
        type="button"
        className={`${buttonPrimary} mt-3 w-full`}
        disabled={saving}
        onClick={() => void finishWorkout()}
      >
        {t("finishWorkout")}
      </button>
    </div>
  );
}
