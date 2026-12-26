import { mkdir, readFile, writeFile, access } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG_PATH = path.join(ROOT, "data", "exercises.json");
const GIF_DIR = path.join(ROOT, "public", "exercises");
const API_BASE = "https://oss.exercisedb.dev/api/v1/exercises";
const PAGE_SIZE = 25;
const PAGE_PAUSE_MS = 1600;
const GIF_PAUSE_MS = 120;
const TRANSLATE_BATCH = 12;
const TRANSLATE_PAUSE_MS = 700;
const MAX_RETRIES = 8;
const RATE_LIMIT_WAIT_MS = 20000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function loadEnvLocal() {
  try {
    const raw = await readFile(path.join(ROOT, ".env.local"), "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = value;
    }
  } catch {
    // .env.local is optional if the variables are already in the environment.
  }
}

async function fileExists(filePath) {
  try {
    await access(filePath, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function fetchWithRetry(url, asBuffer = false) {
  let lastError = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.status === 429) {
        const retryAfter = Number(response.headers.get("retry-after"));
        const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : RATE_LIMIT_WAIT_MS;
        throw Object.assign(new Error(`HTTP 429 for ${url}`), { wait });
      }
      if (response.status === 404) {
        throw Object.assign(new Error(`HTTP 404 for ${url}`), { fatal: true });
      }
      if (!response.ok) {
        throw new Error(`HTTP ${response.status} for ${url}`);
      }
      return asBuffer ? Buffer.from(await response.arrayBuffer()) : await response.json();
    } catch (error) {
      lastError = error;
      if (error && typeof error === "object" && "fatal" in error && error.fatal) {
        throw error;
      }
      const wait =
        error && typeof error === "object" && "wait" in error && typeof error.wait === "number"
          ? error.wait
          : 800 * 2 ** (attempt - 1);
      console.warn(`Reintento ${attempt}/${MAX_RETRIES} en ${wait}ms: ${url}`);
      await sleep(wait);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function asStringArray(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => typeof item === "string" && item.trim()).map((item) => item.trim());
}

function mapExercise(raw) {
  const id = typeof raw.exerciseId === "string" ? raw.exerciseId.trim() : "";
  const name = typeof raw.name === "string" ? raw.name.trim() : "";
  if (!id || !name) return null;
  return {
    id,
    name,
    nameEs: "",
    targetMuscles: asStringArray(raw.targetMuscles),
    bodyParts: asStringArray(raw.bodyParts),
    equipments: asStringArray(raw.equipments),
    secondaryMuscles: asStringArray(raw.secondaryMuscles),
    instructions: asStringArray(raw.instructions),
    instructionsEs: [],
    gif: `/exercises/${id}.gif`,
    gifUrl: typeof raw.gifUrl === "string" ? raw.gifUrl.trim() : `https://static.exercisedb.dev/media/${id}.gif`,
  };
}

async function readExistingCatalog() {
  try {
    const raw = JSON.parse(await readFile(CATALOG_PATH, "utf8"));
    if (!Array.isArray(raw)) return new Map();
    const map = new Map();
    for (const item of raw) {
      if (item && typeof item.id === "string") map.set(item.id, item);
    }
    return map;
  } catch {
    return new Map();
  }
}

async function downloadCatalog(existing) {
  const exercises = [];
  const seen = new Set();
  if (existing.size >= 1500) {
    console.log(`Catálogo local ya tiene ${existing.size} ejercicios. Se omite la descarga de metadatos.`);
    return [...existing.values()].map((item) => ({
      ...mapExercise({
        exerciseId: item.id,
        name: item.name,
        gifUrl: `https://static.exercisedb.dev/media/${item.id}.gif`,
        targetMuscles: item.targetMuscles,
        bodyParts: item.bodyParts,
        equipments: item.equipments,
        secondaryMuscles: item.secondaryMuscles,
        instructions: item.instructions,
      }),
      nameEs: typeof item.nameEs === "string" ? item.nameEs : "",
      instructionsEs: Array.isArray(item.instructionsEs) ? item.instructionsEs : [],
    })).filter(Boolean);
  }

  let cursor = null;
  let page = 0;
  while (true) {
    page += 1;
    const url = cursor
      ? `${API_BASE}?limit=${PAGE_SIZE}&after=${encodeURIComponent(cursor)}`
      : `${API_BASE}?limit=${PAGE_SIZE}`;
    const payload = await fetchWithRetry(url);
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    for (const row of rows) {
      const mapped = mapExercise(row);
      if (!mapped || seen.has(mapped.id)) continue;
      seen.add(mapped.id);
      const previous = existing.get(mapped.id);
      exercises.push({
        ...mapped,
        nameEs: typeof previous?.nameEs === "string" ? previous.nameEs : "",
        instructionsEs: Array.isArray(previous?.instructionsEs) ? previous.instructionsEs : [],
      });
    }
    const total = payload?.meta?.total ?? "?";
    console.log(`Página ${page}: ${exercises.length}/${total} ejercicios`);
    await writeCatalog(exercises);
    if (!payload?.meta?.hasNextPage || !payload?.meta?.nextCursor) break;
    cursor = payload.meta.nextCursor;
    await sleep(PAGE_PAUSE_MS);
  }
  return exercises;
}

async function downloadGifs(exercises) {
  await mkdir(GIF_DIR, { recursive: true });
  let downloaded = 0;
  let skipped = 0;
  for (const exercise of exercises) {
    const dest = path.join(GIF_DIR, `${exercise.id}.gif`);
    if (await fileExists(dest)) {
      skipped += 1;
      continue;
    }
    try {
      const buffer = await fetchWithRetry(exercise.gifUrl, true);
      await writeFile(dest, buffer);
      downloaded += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (message.includes("HTTP 404")) {
        console.warn(`GIF no disponible, se omite: ${exercise.id}`);
        continue;
      }
      throw error;
    }
    if (downloaded % 25 === 0) {
      console.log(`GIFs descargados: ${downloaded} (omitidos ${skipped})`);
    }
    await sleep(GIF_PAUSE_MS);
  }
  console.log(`GIFs listos. Nuevos: ${downloaded}. Ya existían: ${skipped}.`);
}

function extractJsonText(raw) {
  const trimmed = String(raw ?? "").trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return (fenced?.[1] ?? trimmed).trim();
}

function translationComplete(exercise) {
  return (
    typeof exercise.nameEs === "string" &&
    exercise.nameEs.trim() &&
    Array.isArray(exercise.instructionsEs) &&
    exercise.instructionsEs.length === exercise.instructions.length &&
    exercise.instructionsEs.every((step) => typeof step === "string" && step.trim())
  );
}

async function translateBatch(ai, model, batch) {
  const payload = batch.map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    instructions: exercise.instructions,
  }));
  const prompt = [
    "Traduce al español de España estos ejercicios de gimnasio.",
    "Devuelve SOLO un JSON con esta forma:",
    '{"items":[{"id":"...","nameEs":"...","instructionsEs":["..."]}]}',
    "Mantén el mismo id y el mismo número de instrucciones, en el mismo orden.",
    "Quita prefijos tipo Step:1. Usa nombres naturales de gimnasio.",
    JSON.stringify(payload),
  ].join("\n");

  let lastError = null;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: {
          responseMimeType: "application/json",
        },
      });
      const parsed = JSON.parse(extractJsonText(response.text));
      const items = Array.isArray(parsed?.items) ? parsed.items : Array.isArray(parsed) ? parsed : [];
      const byId = new Map();
      for (const item of items) {
        if (!item || typeof item.id !== "string") continue;
        const nameEs = [item.nameEs, item.name]
          .find((value) => typeof value === "string" && value.trim())
          ?.trim() ?? "";
        const instructionsEs = asStringArray(item.instructionsEs).length
          ? asStringArray(item.instructionsEs)
          : asStringArray(item.instructions);
        if (nameEs) byId.set(item.id, { nameEs, instructionsEs });
      }
      return byId;
    } catch (error) {
      lastError = error;
      const wait = 1000 * 2 ** (attempt - 1);
      console.warn(`Traducción: reintento ${attempt}/${MAX_RETRIES} en ${wait}ms`);
      await sleep(wait);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function translateCatalog(exercises) {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
  const model = process.env.GEMINI_MODEL?.trim() ?? "";
  if (!apiKey || !model) {
    throw new Error("Faltan GEMINI_API_KEY y GEMINI_MODEL en .env.local para traducir el catálogo.");
  }
  const pending = exercises.filter((exercise) => !translationComplete(exercise));
  if (pending.length === 0) {
    console.log("Traducciones ya completas.");
    return;
  }
  const ai = new GoogleGenAI({ apiKey });
  console.log(`Traduciendo ${pending.length} ejercicios con ${model}...`);
  for (let index = 0; index < pending.length; index += TRANSLATE_BATCH) {
    const batch = pending.slice(index, index + TRANSLATE_BATCH);
    const translated = await translateBatch(ai, model, batch);
    for (const exercise of batch) {
      let item = translated.get(exercise.id);
      if (!item || item.instructionsEs.length !== exercise.instructions.length) {
        const single = await translateBatch(ai, model, [exercise]);
        item = single.get(exercise.id);
      }
      if (!item) {
        throw new Error(`Gemini no devolvió traducción para ${exercise.id}`);
      }
      if (item.instructionsEs.length !== exercise.instructions.length) {
        throw new Error(`Gemini devolvió un número distinto de instrucciones para ${exercise.id}`);
      }
      exercise.nameEs = item.nameEs;
      exercise.instructionsEs = item.instructionsEs;
    }
    await writeCatalog(exercises);
    console.log(`Traducidos ${Math.min(index + batch.length, pending.length)}/${pending.length}`);
    await sleep(TRANSLATE_PAUSE_MS);
  }
}

async function writeCatalog(exercises) {
  await mkdir(path.dirname(CATALOG_PATH), { recursive: true });
  const serializable = exercises.map((exercise) => ({
    id: exercise.id,
    name: exercise.name,
    nameEs: exercise.nameEs,
    targetMuscles: exercise.targetMuscles,
    bodyParts: exercise.bodyParts,
    equipments: exercise.equipments,
    secondaryMuscles: exercise.secondaryMuscles,
    instructions: exercise.instructions,
    instructionsEs: exercise.instructionsEs,
    gif: exercise.gif,
  }));
  await writeFile(CATALOG_PATH, `${JSON.stringify(serializable, null, 2)}\n`, "utf8");
}

async function main() {
  await loadEnvLocal();
  await mkdir(path.dirname(CATALOG_PATH), { recursive: true });
  await mkdir(GIF_DIR, { recursive: true });

  const existing = await readExistingCatalog();
  console.log("Descargando catálogo de ExerciseDB...");
  const exercises = await downloadCatalog(existing);
  if (exercises.length === 0) {
    throw new Error("ExerciseDB no devolvió ejercicios.");
  }

  await writeCatalog(exercises);
  console.log("Descargando GIFs...");
  await downloadGifs(exercises);
  await translateCatalog(exercises);
  await writeCatalog(exercises);
  console.log(`Catálogo guardado en data/exercises.json (${exercises.length} ejercicios).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
