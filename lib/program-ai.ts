import { Type } from "@google/genai";
import type { CatalogBrief } from "@/lib/program";
import type { NutritionGoal, TrainingPlace, TrainingStyle } from "@/lib/types";

export const programResponseSchema = {
  type: Type.OBJECT,
  properties: {
    sessions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          weekday: { type: Type.NUMBER },
          nombre: { type: Type.STRING },
          enfoque: { type: Type.STRING },
          notas: { type: Type.STRING },
          exercises: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                exercise_id: { type: Type.STRING },
                alternatives: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ["exercise_id", "alternatives"],
            },
          },
        },
        required: ["weekday", "nombre", "enfoque", "notas", "exercises"],
      },
    },
  },
  required: ["sessions"],
};

export const programJsonSchema = {
  type: "object",
  properties: {
    sessions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          weekday: { type: "number" },
          nombre: { type: "string" },
          enfoque: { type: "string" },
          notas: { type: "string" },
          exercises: {
            type: "array",
            items: {
              type: "object",
              properties: {
                exercise_id: { type: "string" },
                alternatives: { type: "array", items: { type: "string" } },
              },
              required: ["exercise_id", "alternatives"],
            },
          },
        },
        required: ["weekday", "nombre", "enfoque", "notas", "exercises"],
      },
    },
  },
  required: ["sessions"],
};

function styleBrief(style: TrainingStyle) {
  if (style === "fuerza") {
    return "Strength: heavy compounds, low reps, long rest, few isolation moves.";
  }
  if (style === "hipertrofia") {
    return "Hypertrophy: mix of compounds and isolation, moderate reps, controlled tempo.";
  }
  if (style === "resistencia") {
    return "Conditioning: higher reps, shorter rest, circuits or supersets, include cardio when it fits.";
  }
  return "Mixed: first lifts are strength-oriented, later accessories are hypertrophy-oriented.";
}

function goalBrief(goal: NutritionGoal) {
  if (goal === "perder") return "Fat loss: keep sessions dense and allow one cardio finisher.";
  if (goal === "ganar_peso") return "Weight gain: prioritize big lifts and recovery, skip extra cardio.";
  if (goal === "ganar") return "Muscle gain: full weekly volume on the chosen muscles, skip extra cardio.";
  if (goal === "comer_mejor") return "General health: balanced weekly coverage, moderate difficulty.";
  return "Maintenance: keep strength and muscle with a sustainable weekly split.";
}

export function programPrompt(
  locale: "es" | "en",
  goal: NutritionGoal,
  place: TrainingPlace,
  style: TrainingStyle,
  sessions: Array<{ weekday: number; focus: string }>,
  catalog: CatalogBrief[],
) {
  const language = locale === "es" ? "Spanish from Spain" : "English";
  const lines = catalog.map(
    (exercise) =>
      `${exercise.id} | ${exercise.name} | parts:${exercise.bodyParts.join(",")} | gear:${exercise.equipments.join(",")} | muscles:${exercise.targetMuscles.join(",")}`,
  );
  return [
    "Build a weekly training program from the catalog below. Make each day distinct.",
    `Write session names, focus labels, and notes in ${language}.`,
    `Goal: ${goal}. Place: ${place}. Style: ${style}.`,
    styleBrief(style),
    goalBrief(goal),
    "Use only exercise ids from the catalog. Never invent ids.",
    "Each session needs 5 or 6 distinct exercises that match that day's focus and the training style.",
    "Prefer compound lifts first, then accessories. Avoid repeating the same id in one session.",
    "For every exercise, give 3 alternative ids from the catalog that train the same muscle and a similar movement pattern.",
    "Notes must be 2 or 3 sentences: how to approach the day, what to prioritize, and how it fits the week.",
    "Focus is a short label such as Push, Pull, Legs, Upper, or Lower, in the requested language.",
    "If the goal is perder or the style is resistencia, you may include one cardio exercise. Otherwise skip cardio unless the focus is cardio.",
    "Do not prescribe weights, calories, or medical advice.",
    "Sessions to fill:",
    ...sessions.map((session) => `- weekday ${session.weekday}: ${session.focus}`),
    "Catalog:",
    ...lines,
  ].join("\n");
}
