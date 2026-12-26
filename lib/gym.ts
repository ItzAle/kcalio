import type { Locale } from "@/lib/types";

export type Exercise = {
  id: string;
  name: string;
  nameEs: string;
  targetMuscles: string[];
  bodyParts: string[];
  equipments: string[];
  secondaryMuscles: string[];
  instructions: string[];
  instructionsEs: string[];
  gif: string;
};

export type GymRoutine = {
  id: string;
  user_id: string;
  nombre: string;
  created_at: string;
  updated_at: string;
};

export type GymRoutineExercise = {
  id: string;
  rutina_id: string;
  user_id: string;
  exercise_id: string;
  orden: number;
  series_objetivo: number;
  reps_objetivo: number;
  peso_objetivo_kg: number;
  descanso_seg: number;
  created_at: string;
};

export type GymWorkout = {
  id: string;
  user_id: string;
  rutina_id: string | null;
  nombre: string;
  iniciado_at: string;
  finalizado_at: string | null;
  duracion_seg: number;
  volumen_total: number;
  created_at: string;
};

export type GymWorkoutSet = {
  id: string;
  entrenamiento_id: string;
  user_id: string;
  exercise_id: string;
  orden_ejercicio: number;
  serie_num: number;
  peso_kg: number;
  reps: number;
  completada: boolean;
  created_at: string;
};

export type WorkoutSetDraft = {
  serie_num: number;
  peso_kg: string;
  reps: string;
  completada: boolean;
};

export type WorkoutExerciseDraft = {
  exercise_id: string;
  descanso_seg: number;
  sets: WorkoutSetDraft[];
};

export const DEFAULT_SETS = 3;
export const DEFAULT_REPS = 10;
export const DEFAULT_WEIGHT_KG = 0;
export const DEFAULT_REST_SEC = 90;
export const REST_PRESETS = [60, 90, 120] as const;
export const EXERCISE_PAGE_SIZE = 24;

export function catalogKey(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export function exerciseName(exercise: Exercise, locale: string) {
  if (locale === "es" && exercise.nameEs.trim()) return exercise.nameEs;
  return exercise.name;
}

export function exerciseInstructions(exercise: Exercise, locale: string) {
  if (locale === "es" && exercise.instructionsEs.length > 0) return exercise.instructionsEs;
  return exercise.instructions;
}

export function stripInstructionPrefix(step: string) {
  return step.replace(/^Step:\s*\d+\s*/i, "").trim();
}

export function parseDecimal(value: string) {
  const numeric = Number(value.replace(",", "."));
  if (!Number.isFinite(numeric) || numeric < 0) return null;
  return numeric;
}

export function parsePositiveInt(value: string) {
  const numeric = Number(value.replace(",", "."));
  if (!Number.isInteger(numeric) || numeric <= 0) return null;
  return numeric;
}

export function parseNonNegativeInt(value: string) {
  const numeric = Number(value.replace(",", "."));
  if (!Number.isInteger(numeric) || numeric < 0) return null;
  return numeric;
}

export function setVolume(pesoKg: number, reps: number) {
  if (!Number.isFinite(pesoKg) || !Number.isFinite(reps) || pesoKg < 0 || reps < 0) return 0;
  return pesoKg * reps;
}

export function workoutVolume(
  sets: Array<{ peso_kg: number; reps: number; completada: boolean }>,
) {
  return sets.reduce((total, set) => {
    if (!set.completada) return total;
    return total + setVolume(set.peso_kg, set.reps);
  }, 0);
}

export function formatDuration(totalSeconds: number) {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  if (hours > 0) return `${hours}:${mm}:${ss}`;
  return `${mm}:${ss}`;
}

export function matchesExerciseQuery(exercise: Exercise, query: string, locale: Locale | string) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const haystack = [
    exercise.name,
    exercise.nameEs,
    exerciseName(exercise, locale),
    ...exercise.targetMuscles,
    ...exercise.bodyParts,
    ...exercise.equipments,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

export function matchesExerciseFilters(
  exercise: Exercise,
  bodyPart: string,
  equipment: string,
) {
  if (bodyPart !== "all" && !exercise.bodyParts.includes(bodyPart)) return false;
  if (equipment !== "all" && !exercise.equipments.includes(equipment)) return false;
  return true;
}

export function uniqueSorted(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

export function exerciseMap(exercises: Exercise[]) {
  return new Map(exercises.map((exercise) => [exercise.id, exercise]));
}
