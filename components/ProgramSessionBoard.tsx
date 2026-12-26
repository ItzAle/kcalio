"use client";

import { ArrowLeftRight, Play } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ExerciseGif } from "@/components/ExerciseGif";
import {
  Field,
  FilterChip,
  Modal,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  eyebrowClass,
  inputClass,
  mutedText,
} from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { formatWeekday } from "@/lib/dates";
import { exerciseName, type Exercise } from "@/lib/gym";
import { gymCatalogLabel } from "@/lib/gym-labels";
import { similarExercises, type ProgramExerciseDraft, type ProgramSessionDraft } from "@/lib/program";

export type BoardExercise = ProgramExerciseDraft & {
  rowId?: string;
};

export type BoardSession = Omit<ProgramSessionDraft, "exercises"> & {
  exercises: BoardExercise[];
  routineId?: string | null;
};

export function ProgramSessionBoard({
  week,
  fecha,
  sessions,
  restWeekdays,
  catalog,
  pool,
  onChangeSession,
  onSwap,
  onPersistExercise,
  onPersistSession,
  startHref,
}: {
  week: string[];
  fecha: string;
  sessions: BoardSession[];
  restWeekdays: number[];
  catalog: Map<string, Exercise>;
  pool: Exercise[];
  onChangeSession: (weekday: number, patch: Partial<BoardSession>) => void;
  onSwap: (weekday: number, exerciseId: string, replacementId: string) => void;
  onPersistExercise?: (weekday: number, exercise: BoardExercise) => void;
  onPersistSession?: (session: BoardSession) => void;
  startHref?: (routineId: string) => string;
}) {
  const t = useTranslations("program");
  const gym = useTranslations("gym");
  const locale = useLocale();
  const days = [...new Set([...sessions.map((session) => session.weekday), ...restWeekdays])].sort(
    (left, right) => left - right,
  );
  const [selected, setSelected] = useState(days[0] ?? 0);
  const [swapId, setSwapId] = useState("");
  const session = sessions.find((item) => item.weekday === selected) ?? null;
  const rest = !session;
  const swapExercise = session?.exercises.find((item) => item.exercise_id === swapId) ?? null;
  const current = swapExercise ? catalog.get(swapExercise.exercise_id) : undefined;
  const usedIds = session?.exercises.map((item) => item.exercise_id) ?? [];
  const preferred = swapExercise
    ? swapExercise.alternatives
        .map((id) => catalog.get(id))
        .filter((exercise): exercise is Exercise => Boolean(exercise))
    : [];
  const alternatives =
    preferred.length > 0 ? preferred : current ? similarExercises(current, pool, usedIds, 8) : [];

  function updateExercise(exerciseId: string, patch: Partial<BoardExercise>) {
    if (!session) return;
    const exercises = session.exercises.map((item) =>
      item.exercise_id === exerciseId ? { ...item, ...patch } : item,
    );
    onChangeSession(session.weekday, { exercises });
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {days.map((weekday) => (
          <FilterChip
            key={weekday}
            active={selected === weekday}
            label={formatWeekday(week[weekday] ?? fecha, locale)}
            onClick={() => {
              setSelected(weekday);
              setSwapId("");
            }}
            className="capitalize"
          />
        ))}
      </div>

      {rest ? (
        <section className={cardClass}>
          <p className={eyebrowClass}>{formatWeekday(week[selected] ?? fecha, locale)}</p>
          <p className="mt-1 font-display text-2xl font-bold">{t("restDay")}</p>
          <p className={`mt-2 ${mutedText}`}>{t("restDayHint")}</p>
        </section>
      ) : session ? (
        <section className={cardClass}>
          <p className={eyebrowClass}>{formatWeekday(week[session.weekday] ?? fecha, locale)}</p>
          <Field label={t("sessionName")}>
            <input
              className={`${inputClass} mt-2`}
              value={session.nombre}
              onChange={(event) => onChangeSession(session.weekday, { nombre: event.target.value })}
              onBlur={() => onPersistSession?.(session)}
            />
          </Field>
          {session.enfoque ? (
            <p className="mt-3 text-sm font-semibold text-lime">{session.enfoque}</p>
          ) : null}
          {session.notas ? <p className={`mt-2 ${mutedText}`}>{session.notas}</p> : null}
          {startHref && session.routineId ? (
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={startHref(session.routineId)} className={buttonPrimary}>
                <Play className="h-4 w-4" aria-hidden />
                {gym("startWorkout")}
              </Link>
              <Link href={`/gym/routines/${session.routineId}`} className={buttonSecondary}>
                {gym("editRoutine")}
              </Link>
            </div>
          ) : null}
          <ul className="mt-4 grid gap-3">
            {session.exercises.map((item) => {
              const exercise = catalog.get(item.exercise_id);
              return (
                <li key={item.rowId ?? item.exercise_id} className="rounded-2xl border border-line bg-background p-3">
                  <div className="flex min-w-0 gap-3">
                    {exercise ? (
                      <ExerciseGif
                        src={exercise.gif}
                        alt={exerciseName(exercise, locale)}
                        className="h-24 w-24 shrink-0 rounded-2xl bg-surface object-contain"
                      />
                    ) : (
                      <span className="h-24 w-24 shrink-0 rounded-2xl bg-surface" aria-hidden />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-semibold capitalize">
                        {exercise ? exerciseName(exercise, locale) : item.exercise_id}
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        {exercise?.targetMuscles[0]
                          ? gymCatalogLabel(gym, "muscles", exercise.targetMuscles[0])
                          : exercise?.bodyParts[0]
                            ? gymCatalogLabel(gym, "bodyParts", exercise.bodyParts[0])
                            : ""}
                        {exercise?.equipments[0]
                          ? ` · ${gymCatalogLabel(gym, "equipments", exercise.equipments[0])}`
                          : ""}
                      </p>
                      <button
                        type="button"
                        className={`${buttonSecondary} mt-3`}
                        onClick={() => setSwapId(item.exercise_id)}
                      >
                        <ArrowLeftRight className="h-4 w-4" aria-hidden />
                        {t("swapExercise")}
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Field label={gym("sets")}>
                      <input
                        className={inputClass}
                        inputMode="numeric"
                        value={String(item.series_objetivo)}
                        onChange={(event) =>
                          updateExercise(item.exercise_id, {
                            series_objetivo: Math.max(1, Number(event.target.value) || 1),
                          })
                        }
                        onBlur={(event) =>
                          onPersistExercise?.(session.weekday, {
                            ...item,
                            series_objetivo: Math.max(1, Number(event.currentTarget.value) || 1),
                          })
                        }
                      />
                    </Field>
                    <Field label={gym("reps")}>
                      <input
                        className={inputClass}
                        inputMode="numeric"
                        value={String(item.reps_objetivo)}
                        onChange={(event) =>
                          updateExercise(item.exercise_id, {
                            reps_objetivo: Math.max(1, Number(event.target.value) || 1),
                          })
                        }
                        onBlur={(event) =>
                          onPersistExercise?.(session.weekday, {
                            ...item,
                            reps_objetivo: Math.max(1, Number(event.currentTarget.value) || 1),
                          })
                        }
                      />
                    </Field>
                    <Field label={gym("weightKg")}>
                      <input
                        className={inputClass}
                        inputMode="decimal"
                        value={String(item.peso_objetivo_kg)}
                        onChange={(event) =>
                          updateExercise(item.exercise_id, {
                            peso_objetivo_kg: Math.max(0, Number(event.target.value.replace(",", ".")) || 0),
                          })
                        }
                        onBlur={(event) =>
                          onPersistExercise?.(session.weekday, {
                            ...item,
                            peso_objetivo_kg: Math.max(0, Number(event.currentTarget.value.replace(",", ".")) || 0),
                          })
                        }
                      />
                    </Field>
                    <Field label={gym("restSec")}>
                      <input
                        className={inputClass}
                        inputMode="numeric"
                        value={String(item.descanso_seg)}
                        onChange={(event) =>
                          updateExercise(item.exercise_id, {
                            descanso_seg: Math.max(0, Number(event.target.value) || 0),
                          })
                        }
                        onBlur={(event) =>
                          onPersistExercise?.(session.weekday, {
                            ...item,
                            descanso_seg: Math.max(0, Number(event.currentTarget.value) || 0),
                          })
                        }
                      />
                    </Field>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {swapExercise && session ? (
        <Modal title={t("swapTitle")} onClose={() => setSwapId("")} wide>
          <p className={`mb-3 ${mutedText}`}>{t("swapHint")}</p>
          {alternatives.length === 0 ? <p className={mutedText}>{t("swapEmpty")}</p> : null}
          <ul className="grid gap-2">
            {alternatives.map((exercise) => (
              <li key={exercise.id}>
                <button
                  type="button"
                  className={`${buttonSecondary} w-full justify-start`}
                  onClick={() => {
                    onSwap(session.weekday, swapExercise.exercise_id, exercise.id);
                    setSwapId("");
                  }}
                >
                  <ExerciseGif src={exercise.gif} alt="" className="h-14 w-14 rounded-xl bg-background object-contain" />
                  <span className="min-w-0 text-left">
                    <span className="block break-words capitalize">{exerciseName(exercise, locale)}</span>
                    <span className="mt-1 block text-sm font-medium text-muted">
                      {exercise.targetMuscles[0]
                        ? gymCatalogLabel(gym, "muscles", exercise.targetMuscles[0])
                        : gymCatalogLabel(gym, "bodyParts", exercise.bodyParts[0] ?? "")}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      ) : null}
    </div>
  );
}
