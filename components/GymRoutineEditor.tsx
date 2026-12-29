"use client";

import { ChevronDown, ChevronUp, Play, Plus } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ExerciseGif } from "@/components/ExerciseGif";
import { GymShell } from "@/components/GymShell";
import {
  EmptyState,
  Field,
  ListSkeleton,
  Modal,
  PageHeader,
  Status,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  inputClass,
} from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { gymCatalogLabel } from "@/lib/gym-labels";
import {
  DEFAULT_REPS,
  DEFAULT_REST_SEC,
  DEFAULT_SETS,
  DEFAULT_WEIGHT_KG,
  REST_PRESETS,
  exerciseName,
  matchesExerciseQuery,
  parseDecimal,
  parseNonNegativeInt,
  parsePositiveInt,
  type Exercise,
  type GymRoutine,
  type GymRoutineExercise,
} from "@/lib/gym";
import { parseGymRoutine, parseGymRoutineExercises } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import { isLocale } from "@/lib/types";

type DraftItem = GymRoutineExercise & {
  seriesText: string;
  repsText: string;
  weightText: string;
  restText: string;
};

function toDraft(item: GymRoutineExercise): DraftItem {
  return {
    ...item,
    seriesText: String(item.series_objetivo),
    repsText: String(item.reps_objetivo),
    weightText: String(item.peso_objetivo_kg),
    restText: String(item.descanso_seg),
  };
}

export function GymRoutineEditor({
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
  const catalog = useMemo(() => new Map(exercises.map((exercise) => [exercise.id, exercise])), [exercises]);
  const [routine, setRoutine] = useState<GymRoutine | null>(null);
  const [name, setName] = useState("");
  const [items, setItems] = useState<DraftItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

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
    const parsed = parseGymRoutine(routineResult.data);
    if (!parsed) {
      setError(common("error"));
      setLoading(false);
      return;
    }
    setRoutine(parsed);
    setName(parsed.nombre);
    setItems(parseGymRoutineExercises(itemsResult.data).map(toDraft));
    setError("");
    setLoading(false);
  }, [common, routineId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const pickerResults = useMemo(
    () => exercises.filter((exercise) => matchesExerciseQuery(exercise, query, locale)).slice(0, 24),
    [exercises, locale, query],
  );

  async function saveRoutine() {
    const nombre = name.trim();
    if (!nombre) {
      setError(t("missingRoutineName"));
      return;
    }
    const parsedItems = items.map((item, index) => {
      const series = parsePositiveInt(item.seriesText);
      const reps = parsePositiveInt(item.repsText);
      const weight = parseDecimal(item.weightText);
      const rest = parseNonNegativeInt(item.restText);
      return { item, index, series, reps, weight, rest };
    });
    if (parsedItems.some((row) => row.series == null || row.reps == null || row.weight == null || row.rest == null)) {
      setError(common("invalidNumber"));
      return;
    }
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      setError(common("error"));
      return;
    }
    const { error: nameError } = await supabase
      .from("rutinas_gym")
      .update({ nombre, updated_at: new Date().toISOString() })
      .eq("id", routineId)
      .eq("user_id", userData.user.id);
    if (nameError) {
      setError(common("error"));
      return;
    }
    for (const row of parsedItems) {
      const { error: updateError } = await supabase
        .from("rutina_ejercicios")
        .update({
          orden: row.index,
          series_objetivo: row.series,
          reps_objetivo: row.reps,
          peso_objetivo_kg: row.weight,
          descanso_seg: row.rest,
        })
        .eq("id", row.item.id)
        .eq("user_id", userData.user.id);
      if (updateError) {
        setError(common("error"));
        return;
      }
    }
    setStatus(t("routineSaved"));
    setError("");
    await load();
  }

  async function addExercise(exerciseId: string) {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setError(common("error"));
      return;
    }
    const { error: insertError } = await supabase.from("rutina_ejercicios").insert({
      rutina_id: routineId,
      user_id: userId,
      exercise_id: exerciseId,
      orden: items.length,
      series_objetivo: DEFAULT_SETS,
      reps_objetivo: DEFAULT_REPS,
      peso_objetivo_kg: DEFAULT_WEIGHT_KG,
      descanso_seg: DEFAULT_REST_SEC,
    });
    if (insertError) {
      setError(common("error"));
      return;
    }
    setPickerOpen(false);
    setQuery("");
    await load();
  }

  async function removeExercise(id: string) {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setError(common("error"));
      return;
    }
    const { error: deleteError } = await supabase
      .from("rutina_ejercicios")
      .delete()
      .eq("id", id)
      .eq("user_id", data.user.id);
    if (deleteError) {
      setError(common("error"));
      return;
    }
    await load();
  }

  function moveItem(index: number, direction: -1 | 1) {
    const next = index + direction;
    if (next < 0 || next >= items.length) return;
    setItems((current) => {
      const copy = [...current];
      const [moved] = copy.splice(index, 1);
      copy.splice(next, 0, moved);
      return copy;
    });
  }

  function updateItem(id: string, patch: Partial<DraftItem>) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  return (
    <GymShell>
      <PageHeader
        title={routine?.nombre || t("editRoutine")}
        action={
          <div className="flex flex-wrap gap-2">
            <Link href={`/gym/workout/${routineId}`} className={buttonPrimary}>
              <Play className="h-4 w-4" aria-hidden />
              {t("startWorkout")}
            </Link>
            <button type="button" className={buttonSecondary} onClick={() => setPickerOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden />
              {t("addExercise")}
            </button>
          </div>
        }
      />
      <Status>{status}</Status>
      {error ? <p className="mb-4 text-sm font-medium text-danger">{error}</p> : null}
      {loading ? <ListSkeleton label={common("loading")} /> : null}
      {!loading ? (
        <>
          <Field label={t("routineName")}>
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          {items.length === 0 ? <div className="mt-4"><EmptyState>{t("emptyRoutine")}</EmptyState></div> : null}
          <ul className="mt-4 grid gap-3">
            {items.map((item, index) => {
              const exercise = catalog.get(item.exercise_id);
              return (
                <li key={item.id} className={cardClass}>
                  <div className="flex min-w-0 gap-3">
                    {exercise ? (
                      <ExerciseGif
                        src={exercise.gif}
                        alt={exerciseName(exercise, locale)}
                        className="h-20 w-20 shrink-0 rounded-2xl bg-background object-contain"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold capitalize">
                        {exercise ? exerciseName(exercise, locale) : item.exercise_id}
                      </p>
                      {exercise?.targetMuscles[0] ? (
                        <p className="text-sm text-muted">{gymCatalogLabel(t, "muscles", exercise.targetMuscles[0])}</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      <button type="button" className={buttonSecondary} onClick={() => moveItem(index, -1)} aria-label={t("moveUp")}>
                        <ChevronUp className="h-4 w-4" />
                      </button>
                      <button type="button" className={buttonSecondary} onClick={() => moveItem(index, 1)} aria-label={t("moveDown")}>
                        <ChevronDown className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Field label={t("sets")}>
                      <input className={inputClass} inputMode="numeric" value={item.seriesText} onChange={(event) => updateItem(item.id, { seriesText: event.target.value })} />
                    </Field>
                    <Field label={t("reps")}>
                      <input className={inputClass} inputMode="numeric" value={item.repsText} onChange={(event) => updateItem(item.id, { repsText: event.target.value })} />
                    </Field>
                    <Field label={t("weightKg")}>
                      <input className={inputClass} inputMode="decimal" value={item.weightText} onChange={(event) => updateItem(item.id, { weightText: event.target.value })} />
                    </Field>
                    <Field label={t("restSec")}>
                      <input className={inputClass} inputMode="numeric" value={item.restText} onChange={(event) => updateItem(item.id, { restText: event.target.value })} />
                    </Field>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {REST_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className={buttonSecondary}
                        onClick={() => updateItem(item.id, { restText: String(preset) })}
                      >
                        {preset}s
                      </button>
                    ))}
                    <button type="button" className={buttonDanger} onClick={() => void removeExercise(item.id)}>
                      {t("removeExercise")}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          <button type="button" className={`${buttonPrimary} mt-4 w-full`} onClick={() => void saveRoutine()}>
            {t("saveRoutine")}
          </button>
        </>
      ) : null}

      {pickerOpen ? (
        <Modal title={t("addExercise")} onClose={() => setPickerOpen(false)} wide>
          <Field label={t("searchExercise")}>
            <input
              className={inputClass}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("searchPlaceholder")}
            />
          </Field>
          <ul className="mt-3 grid gap-2">
            {pickerResults.map((exercise) => (
              <li key={exercise.id}>
                <button
                  type="button"
                  className={`${buttonSecondary} w-full justify-start`}
                  onClick={() => void addExercise(exercise.id)}
                >
                  <ExerciseGif src={exercise.gif} alt="" className="h-12 w-12 rounded-xl bg-background object-contain" />
                  <span className="min-w-0 break-words capitalize">{exerciseName(exercise, locale)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      ) : null}
    </GymShell>
  );
}
