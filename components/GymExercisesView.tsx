"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { ExerciseGif } from "@/components/ExerciseGif";
import { GymShell } from "@/components/GymShell";
import {
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Status,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  inputClass,
  mutedText,
} from "@/components/ui";
import { gymCatalogLabel } from "@/lib/gym-labels";
import {
  DEFAULT_REPS,
  DEFAULT_REST_SEC,
  DEFAULT_SETS,
  DEFAULT_WEIGHT_KG,
  EXERCISE_PAGE_SIZE,
  exerciseInstructions,
  exerciseName,
  matchesExerciseFilters,
  matchesExerciseQuery,
  stripInstructionPrefix,
  uniqueSorted,
  type Exercise,
  type GymRoutine,
} from "@/lib/gym";
import { parseGymRoutines } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import { isLocale } from "@/lib/types";

export function GymExercisesView({ exercises }: { exercises: Exercise[] }) {
  const t = useTranslations("gym");
  const common = useTranslations("common");
  const localeRaw = useLocale();
  const locale = isLocale(localeRaw) ? localeRaw : "es";
  const [query, setQuery] = useState("");
  const [bodyPart, setBodyPart] = useState("all");
  const [equipment, setEquipment] = useState("all");
  const [visible, setVisible] = useState(EXERCISE_PAGE_SIZE);
  const [selected, setSelected] = useState<Exercise | null>(null);
  const [routines, setRoutines] = useState<GymRoutine[]>([]);
  const [pickRoutine, setPickRoutine] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const bodyParts = useMemo(
    () => uniqueSorted(exercises.flatMap((exercise) => exercise.bodyParts)),
    [exercises],
  );
  const equipments = useMemo(
    () => uniqueSorted(exercises.flatMap((exercise) => exercise.equipments)),
    [exercises],
  );
  const filtered = useMemo(
    () =>
      exercises.filter(
        (exercise) =>
          matchesExerciseQuery(exercise, query, locale) &&
          matchesExerciseFilters(exercise, bodyPart, equipment),
      ),
    [bodyPart, equipment, exercises, locale, query],
  );
  const shown = filtered.slice(0, visible);

  useEffect(() => {
    const supabase = createClient();
    void supabase
      .from("rutinas_gym")
      .select("*")
      .order("updated_at", { ascending: false })
      .then(({ data, error: loadError }) => {
        if (loadError) {
          setError(loadError.message.includes("rutinas_gym") ? t("missingTables") : common("error"));
          return;
        }
        setRoutines(parseGymRoutines(data));
      });
  }, [common, t]);

  async function addToRoutine(routineId: string) {
    if (!selected) return;
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      setError(common("error"));
      return;
    }
    const { data: current, error: loadError } = await supabase
      .from("rutina_ejercicios")
      .select("orden")
      .eq("rutina_id", routineId)
      .order("orden", { ascending: false })
      .limit(1);
    if (loadError) {
      setError(common("error"));
      return;
    }
    const nextOrder = (current?.[0]?.orden ?? -1) + 1;
    const { error: insertError } = await supabase.from("rutina_ejercicios").insert({
      rutina_id: routineId,
      user_id: userId,
      exercise_id: selected.id,
      orden: nextOrder,
      series_objetivo: DEFAULT_SETS,
      reps_objetivo: DEFAULT_REPS,
      peso_objetivo_kg: DEFAULT_WEIGHT_KG,
      descanso_seg: DEFAULT_REST_SEC,
    });
    if (insertError) {
      setError(common("error"));
      return;
    }
    await supabase
      .from("rutinas_gym")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", routineId)
      .eq("user_id", userId);
    setPickRoutine(false);
    setStatus(t("addedToRoutine"));
    setError("");
  }

  return (
    <GymShell>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <Status>{status}</Status>
      {error ? <p className="mb-4 text-sm font-medium text-danger">{error}</p> : null}
      {exercises.length === 0 ? <EmptyState>{t("emptyCatalog")}</EmptyState> : null}
      {exercises.length > 0 ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={common("search")}>
              <input
                className={inputClass}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisible(EXERCISE_PAGE_SIZE);
                }}
                placeholder={t("searchPlaceholder")}
              />
            </Field>
            <Field label={t("filterBodyPart")}>
              <select
                className={inputClass}
                value={bodyPart}
                onChange={(event) => {
                  setBodyPart(event.target.value);
                  setVisible(EXERCISE_PAGE_SIZE);
                }}
              >
                <option value="all">{t("allBodyParts")}</option>
                {bodyParts.map((part) => (
                  <option key={part} value={part}>
                    {gymCatalogLabel(t, "bodyParts", part)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("filterEquipment")}>
              <select
                className={inputClass}
                value={equipment}
                onChange={(event) => {
                  setEquipment(event.target.value);
                  setVisible(EXERCISE_PAGE_SIZE);
                }}
              >
                <option value="all">{t("allEquipments")}</option>
                {equipments.map((item) => (
                  <option key={item} value={item}>
                    {gymCatalogLabel(t, "equipments", item)}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <p className={`mt-4 ${mutedText}`}>{t("showing", { shown: shown.length, total: filtered.length })}</p>
          {filtered.length === 0 ? <div className="mt-4"><EmptyState>{t("noResults")}</EmptyState></div> : null}
          <ul className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
            {shown.map((exercise) => (
              <li key={exercise.id}>
                <button
                  type="button"
                  className={`${cardClass} flex h-full w-full min-w-0 flex-col gap-3 text-left transition active:scale-[0.98]`}
                  onClick={() => setSelected(exercise)}
                >
                  <span className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-background">
                    <ExerciseGif
                      src={exercise.gif}
                      alt={exerciseName(exercise, locale)}
                      className="h-full w-full object-contain"
                    />
                  </span>
                  <span className="min-w-0">
                    <span className="block break-words font-semibold capitalize">{exerciseName(exercise, locale)}</span>
                    <span className="mt-1 block text-sm text-muted">
                      {exercise.targetMuscles[0]
                        ? gymCatalogLabel(t, "muscles", exercise.targetMuscles[0])
                        : gymCatalogLabel(t, "bodyParts", exercise.bodyParts[0] ?? "")}
                      {" · "}
                      {exercise.equipments[0] ? gymCatalogLabel(t, "equipments", exercise.equipments[0]) : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {visible < filtered.length ? (
            <button
              type="button"
              className={`${buttonSecondary} mt-4 w-full`}
              onClick={() => setVisible((count) => count + EXERCISE_PAGE_SIZE)}
            >
              {t("loadMore")}
            </button>
          ) : null}
        </>
      ) : null}

      {selected ? (
        <Modal
          title={pickRoutine ? t("chooseRoutine") : exerciseName(selected, locale)}
          onClose={() => {
            if (pickRoutine) {
              setPickRoutine(false);
              return;
            }
            setSelected(null);
          }}
          wide={!pickRoutine}
          footer={
            pickRoutine ? undefined : (
              <button type="button" className={`${buttonPrimary} w-full`} onClick={() => setPickRoutine(true)}>
                {t("addToRoutine")}
              </button>
            )
          }
        >
          {pickRoutine ? (
            routines.length === 0 ? (
              <EmptyState>{t("noRoutines")}</EmptyState>
            ) : (
              <ul className="grid gap-2">
                {routines.map((routine) => (
                  <li key={routine.id}>
                    <button
                      type="button"
                      className={`${buttonSecondary} w-full justify-start`}
                      onClick={() => void addToRoutine(routine.id)}
                    >
                      {routine.nombre}
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : (
            <>
              <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-background sm:aspect-[16/10]">
                <ExerciseGif
                  src={selected.gif}
                  alt={exerciseName(selected, locale)}
                  className="h-full w-full object-contain"
                />
              </div>
              <dl className="mt-4 grid gap-3 text-sm">
                <div>
                  <dt className="font-semibold">{t("primaryMuscle")}</dt>
                  <dd className="text-muted">
                    {selected.targetMuscles.map((muscle) => gymCatalogLabel(t, "muscles", muscle)).join(", ")}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">{t("secondaryMuscles")}</dt>
                  <dd className="text-muted">
                    {selected.secondaryMuscles.length > 0
                      ? selected.secondaryMuscles.map((muscle) => gymCatalogLabel(t, "muscles", muscle)).join(", ")
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold">{t("equipment")}</dt>
                  <dd className="text-muted">
                    {selected.equipments.map((item) => gymCatalogLabel(t, "equipments", item)).join(", ")}
                  </dd>
                </div>
              </dl>
              <h3 className="mt-5 font-display text-2xl font-bold">{t("instructions")}</h3>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-base">
                {exerciseInstructions(selected, locale).map((step, index) => (
                  <li key={`${selected.id}-${index}`}>{stripInstructionPrefix(step)}</li>
                ))}
              </ol>
            </>
          )}
        </Modal>
      ) : null}
    </GymShell>
  );
}
