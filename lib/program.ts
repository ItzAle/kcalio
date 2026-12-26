import { catalogKey, type Exercise } from "@/lib/gym";
import { asNumber, asRecord, asString } from "@/lib/parse";
import {
  HOME_EQUIPMENT,
  TRAINING_ZONES,
  isBodySex,
  isHomeEquipment,
  isMealCount,
  isNutritionGoal,
  isTrainingDays,
  isTrainingPlace,
  isTrainingStyle,
  isTrainingZone,
  type BodySex,
  type HomeEquipment,
  type MealCount,
  type MenuResponse,
  type NutritionGoal,
  type TrainingDays,
  type TrainingPlace,
  type TrainingStyle,
  type TrainingZone,
} from "@/lib/types";
import type { DailyTargets } from "@/lib/nutrition";

export const PROGRAM_NAME_MAX = 80;
export const SESSION_EXERCISE_COUNT = 6;
export const CATALOG_SHORTLIST_MAX = 90;

export const GYM_ONLY_EQUIPMENT = [
  "cable",
  "leverage machine",
  "smith machine",
  "sled machine",
  "assisted",
  "olympic barbell",
  "trap bar",
  "elliptical machine",
  "stationary bike",
  "stepmill machine",
  "ski ergometer",
  "upper body ergometer",
  "tire",
  "hammer",
] as const;

export type TrainingProfile = {
  user_id: string;
  peso_kg: number;
  altura_cm: number;
  edad: number;
  sexo: BodySex;
  dias_entreno: TrainingDays;
  lugar: TrainingPlace;
  equipo_casa: HomeEquipment[];
  musculos: TrainingZone[];
  estilo: TrainingStyle;
  tomas: MealCount;
};

export type TrainingProfileInput = Omit<TrainingProfile, "user_id">;

export type ProgramExerciseDraft = {
  exercise_id: string;
  series_objetivo: number;
  reps_objetivo: number;
  peso_objetivo_kg: number;
  descanso_seg: number;
  alternatives: string[];
};

export type ProgramSessionDraft = {
  weekday: number;
  nombre: string;
  notas: string;
  enfoque: string;
  exercises: ProgramExerciseDraft[];
};

export type ProgramSplitDay = {
  weekday: number;
  rest: boolean;
  routine_id: string | null;
  session_name: string;
  session_notes: string;
  enfoque: string;
};

export type SavedProgram = {
  id: string;
  user_id: string;
  nombre: string;
  objetivo: NutritionGoal;
  lugar: TrainingPlace;
  kcal_entreno: number;
  kcal_descanso: number;
  proteinas_g: number;
  hidratos_g: number;
  grasas_g: number;
  split: ProgramSplitDay[];
  plan_entreno_id: string | null;
  plan_descanso_id: string | null;
  estilo: TrainingStyle;
  created_at: string;
  updated_at: string;
};

export type ProgramDraft = {
  targets: DailyTargets;
  sessions: ProgramSessionDraft[];
  restWeekdays: number[];
  menuEntreno: MenuResponse;
  menuDescanso: MenuResponse;
};

export type ProgramRequest = TrainingProfileInput & {
  objetivo: NutritionGoal;
  locale: "es" | "en";
};

export type CatalogBrief = {
  id: string;
  name: string;
  bodyParts: string[];
  equipments: string[];
  targetMuscles: string[];
};

const WEEKDAY_MAP: Record<TrainingDays, number[]> = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
};

const ZONE_BODYPARTS: Record<TrainingZone, string[]> = {
  chest: ["chest"],
  back: ["back"],
  "upper legs": ["upper legs", "lower legs"],
  shoulders: ["shoulders"],
  "upper arms": ["upper arms", "lower arms"],
  waist: ["waist"],
  cardio: ["cardio"],
  "full body": ["chest", "back", "upper legs", "shoulders", "upper arms", "waist", "cardio"],
};

export function allowedHomeEquipment(selected: readonly string[]): HomeEquipment[] {
  const unique = new Set<HomeEquipment>(["bodyweight"]);
  for (const item of selected) {
    if (isHomeEquipment(item)) unique.add(item);
  }
  return HOME_EQUIPMENT.filter((item) => unique.has(item));
}

export function parseTrainingZones(value: unknown): TrainingZone[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<TrainingZone>();
  for (const item of value) {
    if (typeof item === "string" && isTrainingZone(item)) seen.add(item);
  }
  return TRAINING_ZONES.filter((item) => seen.has(item));
}

export function parseHomeEquipment(value: unknown): HomeEquipment[] {
  return allowedHomeEquipment(Array.isArray(value) ? value.map(String) : []);
}

export function parseTrainingProfile(value: unknown): TrainingProfile | null {
  const record = asRecord(value);
  if (!record) return null;
  const userId = asString(record.user_id);
  const sexo = asString(record.sexo);
  const lugar = asString(record.lugar);
  const days = Math.round(asNumber(record.dias_entreno));
  const meals = Math.round(asNumber(record.tomas, 4));
  const styleText = asString(record.estilo) || "mixto";
  const peso = asNumber(record.peso_kg);
  const altura = asNumber(record.altura_cm);
  const edad = Math.round(asNumber(record.edad));
  if (
    !userId ||
    !isBodySex(sexo) ||
    !isTrainingPlace(lugar) ||
    !isTrainingDays(days) ||
    !isMealCount(meals) ||
    !isTrainingStyle(styleText)
  ) {
    return null;
  }
  if (peso < 30 || peso > 300 || altura < 120 || altura > 230 || edad < 14 || edad > 90) return null;
  return {
    user_id: userId,
    peso_kg: peso,
    altura_cm: altura,
    edad,
    sexo,
    dias_entreno: days,
    lugar,
    equipo_casa: parseHomeEquipment(record.equipo_casa),
    musculos: parseTrainingZones(record.musculos),
    estilo: styleText,
    tomas: meals,
  };
}

export function parseProgramRequest(value: unknown): ProgramRequest | null {
  const record = asRecord(value);
  if (!record) return null;
  const objetivo = asString(record.objetivo);
  const locale = asString(record.locale);
  const profile = parseTrainingProfile({ ...record, user_id: "request" });
  if (!profile || !isNutritionGoal(objetivo) || (locale !== "es" && locale !== "en")) return null;
  if (profile.musculos.length === 0) return null;
  return {
    peso_kg: profile.peso_kg,
    altura_cm: profile.altura_cm,
    edad: profile.edad,
    sexo: profile.sexo,
    dias_entreno: profile.dias_entreno,
    lugar: profile.lugar,
    equipo_casa: profile.equipo_casa,
    musculos: profile.musculos,
    estilo: profile.estilo,
    tomas: profile.tomas,
    objetivo,
    locale,
  };
}

export function parseSplit(value: unknown): ProgramSplitDay[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];
    const weekday = Math.round(asNumber(record.weekday, -1));
    if (weekday < 0 || weekday > 6) return [];
    const rest = record.rest === true;
    const routineId = asString(record.routine_id);
    return [
      {
        weekday,
        rest,
        routine_id: rest ? null : routineId || null,
        session_name: asString(record.session_name),
        session_notes: asString(record.session_notes),
        enfoque: asString(record.enfoque),
      },
    ];
  });
}

export function parseSavedProgram(value: unknown): SavedProgram | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const nombre = asString(record.nombre);
  const objetivo = asString(record.objetivo);
  const lugar = asString(record.lugar);
  const styleText = asString(record.estilo) || "mixto";
  if (!id || !userId || !nombre || !isNutritionGoal(objetivo) || !isTrainingPlace(lugar) || !isTrainingStyle(styleText)) {
    return null;
  }
  return {
    id,
    user_id: userId,
    nombre,
    objetivo,
    lugar,
    kcal_entreno: Math.max(0, asNumber(record.kcal_entreno)),
    kcal_descanso: Math.max(0, asNumber(record.kcal_descanso)),
    proteinas_g: Math.max(0, asNumber(record.proteinas_g)),
    hidratos_g: Math.max(0, asNumber(record.hidratos_g)),
    grasas_g: Math.max(0, asNumber(record.grasas_g)),
    split: parseSplit(record.split),
    plan_entreno_id: asString(record.plan_entreno_id) || null,
    plan_descanso_id: asString(record.plan_descanso_id) || null,
    estilo: styleText,
    created_at: asString(record.created_at),
    updated_at: asString(record.updated_at),
  };
}

export function trainingWeekdays(days: TrainingDays) {
  return WEEKDAY_MAP[days];
}

export function restWeekdays(days: TrainingDays) {
  const training = new Set(trainingWeekdays(days));
  return [0, 1, 2, 3, 4, 5, 6].filter((day) => !training.has(day));
}

export function bodyPartsForZones(zones: readonly TrainingZone[]) {
  if (zones.includes("full body") || zones.length === 0) {
    return ZONE_BODYPARTS["full body"];
  }
  return [...new Set(zones.flatMap((zone) => ZONE_BODYPARTS[zone]))];
}

export function allowedEquipment(place: TrainingPlace, home: readonly HomeEquipment[]) {
  if (place === "gimnasio" || place === "ambos") return null;
  return new Set<string>(allowedHomeEquipment(home));
}

export function exerciseFitsPlace(exercise: Exercise, place: TrainingPlace, home: readonly HomeEquipment[]) {
  const allowed = allowedEquipment(place, home);
  if (!allowed) return true;
  if (exercise.equipments.length === 0) return true;
  return exercise.equipments.every((item) => allowed.has(item));
}

export function exerciseFitsZones(exercise: Exercise, zones: readonly TrainingZone[]) {
  const parts = bodyPartsForZones(zones);
  return exercise.bodyParts.some((part) => parts.includes(part));
}

export function filterCatalog(
  catalog: Exercise[],
  place: TrainingPlace,
  home: readonly HomeEquipment[],
  zones: readonly TrainingZone[],
) {
  return catalog.filter(
    (exercise) => exerciseFitsPlace(exercise, place, home) && exerciseFitsZones(exercise, zones),
  );
}

function selectedZones(zones: readonly TrainingZone[]): TrainingZone[] {
  if (zones.includes("full body") || zones.length === 0) {
    return TRAINING_ZONES.filter((zone) => zone !== "full body");
  }
  return [...zones];
}

function pickZones(selected: readonly TrainingZone[], wanted: readonly TrainingZone[]) {
  return wanted.filter((zone) => selected.includes(zone));
}

export function sessionFocus(zones: readonly TrainingZone[], sessionIndex: number, sessionCount: number): TrainingZone[] {
  const selected = selectedZones(zones);
  const upper = pickZones(selected, ["chest", "back", "shoulders", "upper arms"]);
  const lower = pickZones(selected, ["upper legs", "waist"]);
  const push = pickZones(selected, ["chest", "shoulders", "upper arms"]);
  const pull = pickZones(selected, ["back"]);
  const legs = pickZones(selected, ["upper legs"]);
  const extras = pickZones(selected, ["waist", "cardio"]);
  const plans: TrainingZone[][] = [];

  if (sessionCount <= 2) {
    if (upper.length > 0 && (lower.length > 0 || legs.length > 0)) {
      plans.push(upper, [...(lower.length > 0 ? lower : legs)]);
    }
  } else if (sessionCount === 3) {
    if (push.length > 0) plans.push(push);
    if (pull.length > 0) plans.push(pull);
    if (legs.length > 0 || extras.length > 0) plans.push([...(legs.length > 0 ? legs : []), ...extras]);
    if (plans.length < 2 && upper.length > 0 && lower.length > 0) {
      plans.length = 0;
      plans.push(upper, lower, selected);
    }
  } else if (sessionCount === 4) {
    if (upper.length > 0 && (legs.length > 0 || lower.length > 0)) {
      const lowerDay = [...(legs.length > 0 ? legs : lower), ...pickZones(selected, ["waist"])];
      plans.push(upper, lowerDay, upper, [...lowerDay, ...pickZones(selected, ["cardio"])]);
    }
  } else {
    if (push.length > 0) plans.push(push);
    if (pull.length > 0) plans.push(pull);
    if (legs.length > 0) plans.push([...legs, ...pickZones(selected, ["waist"])]);
    if (sessionCount >= 5 && upper.length > 0) plans.push(upper);
    if (sessionCount >= 6) plans.push([...(lower.length > 0 ? lower : legs), ...extras].filter((zone) => selected.includes(zone)));
  }

  const usable = plans.filter((plan) => plan.length > 0);
  if (usable.length === 0) {
    return [selected[sessionIndex % selected.length] ?? "full body"];
  }
  return usable[sessionIndex % usable.length] ?? selected;
}

export function prescriptionForStyle(
  style: TrainingStyle,
  goal: NutritionGoal,
  cardio: boolean,
  index = 0,
) {
  if (cardio) {
    if (style === "resistencia" || goal === "perder") {
      return { series_objetivo: 1, reps_objetivo: 20, peso_objetivo_kg: 0, descanso_seg: 30 };
    }
    return { series_objetivo: 1, reps_objetivo: 12, peso_objetivo_kg: 0, descanso_seg: 45 };
  }
  if (style === "fuerza") {
    return { series_objetivo: 5, reps_objetivo: 5, peso_objetivo_kg: 0, descanso_seg: 150 };
  }
  if (style === "hipertrofia") {
    return { series_objetivo: 4, reps_objetivo: 10, peso_objetivo_kg: 0, descanso_seg: 90 };
  }
  if (style === "resistencia") {
    return { series_objetivo: 3, reps_objetivo: 18, peso_objetivo_kg: 0, descanso_seg: 45 };
  }
  if (index < 2) {
    return { series_objetivo: 4, reps_objetivo: 6, peso_objetivo_kg: 0, descanso_seg: 120 };
  }
  return { series_objetivo: 3, reps_objetivo: 12, peso_objetivo_kg: 0, descanso_seg: 75 };
}

export function prescriptionForGoal(goal: NutritionGoal, cardio: boolean) {
  return prescriptionForStyle("mixto", goal, cardio, cardio ? 0 : 2);
}

export function shortlistCatalog(exercises: Exercise[], locale: "es" | "en"): CatalogBrief[] {
  const byPart = new Map<string, Exercise[]>();
  for (const exercise of exercises) {
    const part = exercise.bodyParts[0] ?? "other";
    const list = byPart.get(part) ?? [];
    list.push(exercise);
    byPart.set(part, list);
  }
  const picked: Exercise[] = [];
  const seen = new Set<string>();
  let added = true;
  while (picked.length < CATALOG_SHORTLIST_MAX && added) {
    added = false;
    for (const list of byPart.values()) {
      const next = list.shift();
      if (!next || seen.has(next.id)) continue;
      seen.add(next.id);
      picked.push(next);
      added = true;
      if (picked.length >= CATALOG_SHORTLIST_MAX) break;
    }
  }
  return picked.map((exercise) => ({
    id: exercise.id,
    name: locale === "es" && exercise.nameEs.trim() ? exercise.nameEs : exercise.name,
    bodyParts: exercise.bodyParts,
    equipments: exercise.equipments,
    targetMuscles: exercise.targetMuscles,
  }));
}

export function similarExercises(
  current: Exercise,
  pool: Exercise[],
  excludeIds: readonly string[],
  limit = 8,
) {
  const exclude = new Set(excludeIds);
  exclude.add(current.id);
  const currentCardio = current.bodyParts.includes("cardio");
  return pool
    .filter((exercise) => !exclude.has(exercise.id))
    .map((exercise) => {
      let score = 0;
      if (exercise.targetMuscles.some((muscle) => current.targetMuscles.includes(muscle))) score += 4;
      if (exercise.bodyParts.some((part) => current.bodyParts.includes(part))) score += 2;
      if (exercise.equipments.some((item) => current.equipments.includes(item))) score += 1;
      if (exercise.bodyParts.includes("cardio") !== currentCardio) score -= 5;
      return { exercise, score };
    })
    .filter((row) => row.score >= 4)
    .sort((left, right) => right.score - left.score)
    .slice(0, limit)
    .map((row) => row.exercise);
}

export function withAlternatives<T extends ProgramExerciseDraft>(
  drafts: T[],
  pool: Exercise[],
  preferred: Record<string, string[]> = {},
): T[] {
  const allowed = new Map(pool.map((exercise) => [exercise.id, exercise]));
  const used = drafts.map((draft) => draft.exercise_id);
  return drafts.map((draft) => {
    const current = allowed.get(draft.exercise_id);
    const fromAi = (preferred[draft.exercise_id] ?? []).filter(
      (id) => allowed.has(id) && id !== draft.exercise_id && !used.includes(id),
    );
    const computed = current ? similarExercises(current, pool, used, 8).map((exercise) => exercise.id) : [];
    return {
      ...draft,
      alternatives: [...new Set([...fromAi, ...computed])].slice(0, 8),
    };
  });
}

export function fallbackSessionExercises(
  pool: Exercise[],
  zones: readonly TrainingZone[],
  goal: NutritionGoal,
  style: TrainingStyle,
  used: Set<string>,
) {
  const focused = pool.filter((exercise) => exerciseFitsZones(exercise, zones));
  const source = focused.length >= 4 ? focused : pool;
  const chosen: ProgramExerciseDraft[] = [];
  const wantCardio =
    (goal === "perder" || style === "resistencia" || zones.includes("cardio")) &&
    source.some((exercise) => exercise.bodyParts.includes("cardio"));
  const strength = source.filter((exercise) => !exercise.bodyParts.includes("cardio"));
  const cardio = source.filter((exercise) => exercise.bodyParts.includes("cardio"));
  const ordered = [...strength, ...cardio];
  for (const exercise of ordered) {
    if (chosen.length >= SESSION_EXERCISE_COUNT) break;
    if (used.has(exercise.id) && ordered.length > SESSION_EXERCISE_COUNT) continue;
    const isCardio = exercise.bodyParts.includes("cardio");
    if (isCardio && !wantCardio && chosen.length < SESSION_EXERCISE_COUNT - 1) continue;
    used.add(exercise.id);
    chosen.push({
      exercise_id: exercise.id,
      ...prescriptionForStyle(style, goal, isCardio, chosen.length),
      alternatives: [],
    });
  }
  if (chosen.length === 0) {
    for (const exercise of pool.slice(0, SESSION_EXERCISE_COUNT)) {
      chosen.push({
        exercise_id: exercise.id,
        ...prescriptionForStyle(style, goal, exercise.bodyParts.includes("cardio"), chosen.length),
        alternatives: [],
      });
    }
  }
  return withAlternatives(chosen, pool);
}

export function validateSessionExercises(
  ids: string[],
  pool: Exercise[],
  goal: NutritionGoal,
  style: TrainingStyle,
  zones: readonly TrainingZone[],
  preferred: Record<string, string[]> = {},
) {
  const allowed = new Map(pool.map((exercise) => [exercise.id, exercise]));
  const used = new Set<string>();
  const chosen: ProgramExerciseDraft[] = [];
  for (const id of ids) {
    const exercise = allowed.get(id);
    if (!exercise || used.has(id)) continue;
    used.add(id);
    chosen.push({
      exercise_id: id,
      ...prescriptionForStyle(style, goal, exercise.bodyParts.includes("cardio"), chosen.length),
      alternatives: [],
    });
    if (chosen.length >= SESSION_EXERCISE_COUNT) break;
  }
  if (chosen.length < 4) {
    const filler = fallbackSessionExercises(pool, zones, goal, style, used);
    for (const item of filler) {
      if (chosen.some((row) => row.exercise_id === item.exercise_id)) continue;
      chosen.push(item);
      if (chosen.length >= SESSION_EXERCISE_COUNT) break;
    }
  }
  return withAlternatives(chosen, pool, preferred);
}

export function sessionName(locale: "es" | "en", zones: readonly TrainingZone[], index: number) {
  const labelsEs: Record<TrainingZone, string> = {
    chest: "Pecho",
    back: "Espalda",
    "upper legs": "Piernas",
    shoulders: "Hombros",
    "upper arms": "Brazos",
    waist: "Core",
    cardio: "Cardio",
    "full body": "Cuerpo completo",
  };
  const labelsEn: Record<TrainingZone, string> = {
    chest: "Chest",
    back: "Back",
    "upper legs": "Legs",
    shoulders: "Shoulders",
    "upper arms": "Arms",
    waist: "Core",
    cardio: "Cardio",
    "full body": "Full body",
  };
  const labels = locale === "es" ? labelsEs : labelsEn;
  const unique = [...new Set(zones.map((zone) => labels[zone]))];
  const focus = unique.slice(0, 3).join(" · ") || (locale === "es" ? "Cuerpo completo" : "Full body");
  return locale === "es" ? `Día ${index + 1}: ${focus}` : `Day ${index + 1}: ${focus}`;
}

export function sessionFocusLabel(locale: "es" | "en", zones: readonly TrainingZone[]) {
  const labelsEs: Record<TrainingZone, string> = {
    chest: "Pecho",
    back: "Espalda",
    "upper legs": "Piernas",
    shoulders: "Hombros",
    "upper arms": "Brazos",
    waist: "Core",
    cardio: "Cardio",
    "full body": "Cuerpo completo",
  };
  const labelsEn: Record<TrainingZone, string> = {
    chest: "Chest",
    back: "Back",
    "upper legs": "Legs",
    shoulders: "Shoulders",
    "upper arms": "Arms",
    waist: "Core",
    cardio: "Cardio",
    "full body": "Full body",
  };
  const labels = locale === "es" ? labelsEs : labelsEn;
  return [...new Set(zones.map((zone) => labels[zone]))].join(" · ");
}

export function fallbackSessionNotes(
  locale: "es" | "en",
  style: TrainingStyle,
  zones: readonly TrainingZone[],
) {
  const focus = sessionFocusLabel(locale, zones);
  if (locale === "es") {
    if (style === "fuerza") {
      return `Sesión de fuerza para ${focus}. Empieza con los básicos, descansa lo indicado y prioriza la técnica antes de subir carga.`;
    }
    if (style === "hipertrofia") {
      return `Sesión de hipertrofia para ${focus}. Controla el recorrido, deja 1 o 2 repeticiones en recámara y completa todos los ejercicios.`;
    }
    if (style === "resistencia") {
      return `Sesión de resistencia para ${focus}. Mantén un ritmo constante, acorta los descansos y termina con el bloque de cardio si aparece.`;
    }
    return `Sesión mixta para ${focus}. Los primeros ejercicios van más pesados; los accesorios, con más repeticiones y menos descanso.`;
  }
  if (style === "fuerza") {
    return `Strength session for ${focus}. Start with the main lifts, take the listed rest, and keep technique ahead of load.`;
  }
  if (style === "hipertrofia") {
    return `Hypertrophy session for ${focus}. Control the range of motion, leave 1 or 2 reps in reserve, and finish every exercise.`;
  }
  if (style === "resistencia") {
    return `Conditioning session for ${focus}. Keep a steady pace, use the shorter rests, and finish with cardio if it is listed.`;
  }
  return `Mixed session for ${focus}. The first lifts are heavier; accessories use more reps and shorter rest.`;
}

export function zoneLabelKey(zone: TrainingZone) {
  return catalogKey(zone);
}

export function equipmentLabelKey(equipment: HomeEquipment) {
  return catalogKey(equipment);
}
