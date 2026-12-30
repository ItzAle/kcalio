import { GoogleGenAI } from "@google/genai";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mp4FallbackText } from "@/lib/fallback-text";
import { geminiFallbackReason, ingestJsonSchema, ingestPrompt, IngestFailure } from "@/lib/gemini-ingest";
import { parseIngestResult, parseLocale } from "@/lib/ingest";
import type { Locale } from "@/lib/types";
import { LinkSourceError } from "@/lib/link-source";
import { forceOllamaFallback, generateOllamaJson, warnOllamaFallback, type OllamaFallbackReason } from "@/lib/ollama-fallback";
import { isGuardFail, requireApiUser } from "@/lib/api-guard";
import { enqueueJob } from "@/lib/jobs";
import { analyzeMp4Path } from "@/lib/video-file";

export const maxDuration = 180;

const MAX_BYTES = 50 * 1024 * 1024;

function failureResponse(error: unknown) {
  if (error instanceof LinkSourceError) {
    return Response.json({ error: error.code }, { status: 400 });
  }
  if (error instanceof IngestFailure) {
    const status = error.code === "model" || error.code === "busy" || error.code === "gemini" ? 502 : 500;
    return Response.json({ error: error.code }, { status });
  }
  const message = error instanceof Error ? error.message : "";
  console.error("ingest-video", message.slice(0, 500));
  const unavailable = message.includes("no longer available") || message.includes("NOT_FOUND");
  return Response.json({ error: unavailable ? "model" : "gemini" }, { status: 502 });
}

async function ingestFromOllama(filePath: string, locale: Locale, reason: OllamaFallbackReason) {
  warnOllamaFallback("mp4", reason);
  const page = await mp4FallbackText(filePath, "", "mp4");
  const text = await generateOllamaJson(`${ingestPrompt(locale, "text")}\n\n${page}`, ingestJsonSchema);
  return parseIngestResult(JSON.parse(text));
}

export async function POST(request: Request) {
  const force = forceOllamaFallback();
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!force && (!apiKey || !model)) {
    return Response.json({ error: "config" }, { status: 500 });
  }

  const guard = await requireApiUser("ingest-video");
  if (isGuardFail(guard)) return guard.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "invalid_file" }, { status: 400 });
  }

  const locale = parseLocale(form.get("locale"));
  const video = form.get("video");
  if (!locale) {
    return Response.json({ error: "invalid_locale" }, { status: 400 });
  }
  if (!(video instanceof File)) {
    return Response.json({ error: "invalid_file" }, { status: 400 });
  }
  const isMp4 = video.type === "video/mp4" || video.name.toLowerCase().endsWith(".mp4");
  if (!isMp4) {
    return Response.json({ error: "invalid_file" }, { status: 400 });
  }
  if (video.size <= 0 || video.size > MAX_BYTES) {
    return Response.json({ error: "too_large" }, { status: 400 });
  }

  const ai = !force && apiKey ? new GoogleGenAI({ apiKey }) : null;
  const tempDir = await mkdtemp(join(tmpdir(), "kcalio-"));
  const filePath = join(tempDir, "video.mp4");
  const bytes = Buffer.from(await video.arrayBuffer());
  if (bytes.length < 12 || bytes.subarray(4, 8).toString("ascii") !== "ftyp") {
    await rm(tempDir, { recursive: true, force: true });
    return Response.json({ error: "invalid_file" }, { status: 400 });
  }
  await writeFile(filePath, bytes);

  return enqueueJob(guard.supabase, guard.userId, "ingest-video", async () => {
    try {
      if (force) {
        return Response.json(await ingestFromOllama(filePath, locale, "force"));
      }
      if (!ai || !model) {
        return Response.json({ error: "config" }, { status: 500 });
      }
      try {
        const text = await analyzeMp4Path(ai, model, filePath, locale);
        return Response.json(parseIngestResult(JSON.parse(text)));
      } catch (error) {
        const reason = geminiFallbackReason(error);
        if (!reason) throw error;
        return Response.json(await ingestFromOllama(filePath, locale, reason));
      }
    } catch (error) {
      return failureResponse(error);
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
}
