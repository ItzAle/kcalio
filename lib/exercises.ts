import { readFile } from "node:fs/promises";
import path from "node:path";
import { cacheLife } from "next/cache";
import { asNumber, asRecord, asString } from "@/lib/parse";
import type { Exercise } from "@/lib/gym";

export { exerciseMap } from "@/lib/gym";

function asStringArray(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const text = asString(item);
    return text ? [text] : [];
  });
}

export function parseExercise(value: unknown): Exercise | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const name = asString(record.name);
  if (!id || !name) return null;
  const gif = asString(record.gif) || `/exercises/${id}.gif`;
  return {
    id,
    name,
    nameEs: asString(record.nameEs),
    targetMuscles: asStringArray(record.targetMuscles),
    bodyParts: asStringArray(record.bodyParts),
    equipments: asStringArray(record.equipments),
    secondaryMuscles: asStringArray(record.secondaryMuscles),
    instructions: asStringArray(record.instructions),
    instructionsEs: asStringArray(record.instructionsEs),
    gif,
  };
}

export function parseExercises(value: unknown): Exercise[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const exercise = parseExercise(item);
    return exercise ? [exercise] : [];
  });
}

export async function loadExerciseCatalog(): Promise<Exercise[]> {
  "use cache";
  cacheLife("days");
  try {
    const filePath = path.join(process.cwd(), "data", "exercises.json");
    const raw = await readFile(filePath, "utf8");
    return parseExercises(JSON.parse(raw) as unknown);
  } catch {
    return [];
  }
}

export function asGymNumber(value: unknown, fallback = 0) {
  return Math.max(0, asNumber(value, fallback));
}
