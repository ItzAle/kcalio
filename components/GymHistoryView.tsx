"use client";

import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { GymShell } from "@/components/GymShell";
import { EmptyState, ListSkeleton, Modal, PageHeader, cardClass } from "@/components/ui";
import { exerciseName, formatDuration, type Exercise, type GymWorkout, type GymWorkoutSet } from "@/lib/gym";
import { formatDateTime, formatNumber } from "@/lib/format";
import { parseGymWorkoutSets, parseGymWorkouts } from "@/lib/parse";
import { createClient } from "@/lib/supabase/client";
import { isLocale } from "@/lib/types";

export function GymHistoryView({ exercises }: { exercises: Exercise[] }) {
  const t = useTranslations("gym");
  const common = useTranslations("common");
  const localeRaw = useLocale();
  const locale = isLocale(localeRaw) ? localeRaw : "es";
  const catalog = useMemo(() => new Map(exercises.map((exercise) => [exercise.id, exercise])), [exercises]);
  const [workouts, setWorkouts] = useState<GymWorkout[]>([]);
  const [selected, setSelected] = useState<GymWorkout | null>(null);
  const [sets, setSets] = useState<GymWorkoutSet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data, error: loadError } = await supabase
      .from("entrenamientos_gym")
      .select("*")
      .not("finalizado_at", "is", null)
      .order("finalizado_at", { ascending: false });
    if (loadError) {
      setError(loadError.message.includes("entrenamientos_gym") ? t("missingTables") : common("error"));
      setLoading(false);
      return;
    }
    setWorkouts(parseGymWorkouts(data));
    setError("");
    setLoading(false);
  }, [common, t]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  async function openWorkout(workout: GymWorkout) {
    const supabase = createClient();
    const { data, error: loadError } = await supabase
      .from("entrenamiento_series")
      .select("*")
      .eq("entrenamiento_id", workout.id)
      .order("orden_ejercicio")
      .order("serie_num");
    if (loadError) {
      setError(common("error"));
      return;
    }
    setSets(parseGymWorkoutSets(data));
    setSelected(workout);
  }

  return (
    <GymShell>
      <PageHeader title={t("historyTitle")} />
      {error ? <p className="mb-4 text-sm font-medium text-danger">{error}</p> : null}
      {loading ? <ListSkeleton label={common("loading")} /> : null}
      {!loading && workouts.length === 0 ? <EmptyState>{t("historyEmpty")}</EmptyState> : null}
      <ul className="grid gap-3">
        {workouts.map((workout) => (
          <li key={workout.id}>
            <button
              type="button"
              className={`${cardClass} flex w-full items-center gap-3 text-left transition hover:bg-background active:scale-[0.98]`}
              onClick={() => void openWorkout(workout)}
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words font-display text-2xl font-bold leading-tight">{workout.nombre}</span>
                <span className="mt-1 block text-sm text-muted">
                  {formatDateTime(workout.finalizado_at || workout.iniciado_at, locale)}
                </span>
                <span className="mt-2 block text-sm">
                  {t("duration")}: {formatDuration(workout.duracion_seg)} · {t("volume")}:{" "}
                  {t("volumeValue", { value: formatNumber(workout.volumen_total, locale, 0) })}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
            </button>
          </li>
        ))}
      </ul>

      {selected ? (
        <Modal title={t("workoutDetail")} onClose={() => setSelected(null)} wide>
          <p className="font-display text-2xl font-bold">{selected.nombre}</p>
          <p className="mt-1 text-sm text-muted">
            {formatDateTime(selected.finalizado_at || selected.iniciado_at, locale)} · {formatDuration(selected.duracion_seg)} ·{" "}
            {t("volumeValue", { value: formatNumber(selected.volumen_total, locale, 0) })}
          </p>
          <p className="mt-2 text-sm">{t("completedSets", { count: sets.length })}</p>
          <ul className="mt-4 grid gap-2">
            {sets.map((set) => {
              const exercise = catalog.get(set.exercise_id);
              return (
                <li key={set.id} className="rounded-2xl border border-line bg-background px-3 py-3">
                  <p className="font-semibold capitalize">
                    {exercise ? exerciseName(exercise, locale) : set.exercise_id}
                  </p>
                  <p className="text-sm text-muted">
                    {t("setLabel", { n: set.serie_num })} · {t("volumeValue", { value: set.peso_kg })} · {set.reps} {t("reps")}
                  </p>
                </li>
              );
            })}
          </ul>
        </Modal>
      ) : null}
    </GymShell>
  );
}
