import { GoogleGenAI } from "@google/genai";
import {
  generateIngestJson,
  ingestJsonSchema,
  ingestPrompt,
  IngestFailure,
} from "@/lib/gemini-ingest";
import { parseIngestResult, parseLocale, type IngestResult } from "@/lib/ingest";
import { ingestPublicLink } from "@/lib/link-ingest";
import { LinkSourceError, publicHttpUrl } from "@/lib/link-source";
import { forceOllamaFallback, generateOllamaJson } from "@/lib/ollama-fallback";
import { asRecord, asString } from "@/lib/parse";
import { isGuardFail, requireApiUser } from "@/lib/api-guard";
import { enqueueJob } from "@/lib/jobs";
import { analyzeMp4Path } from "@/lib/video-file";

export const maxDuration = 180;

function failureResponse(error: unknown) {
  if (error instanceof LinkSourceError) {
    return Response.json({ error: error.code }, { status: 400 });
  }
  if (error instanceof IngestFailure) {
    return Response.json({ error: error.code }, { status: 502 });
  }
  const message = error instanceof Error ? error.message : "";
  console.error("ingest-link", message.slice(0, 500));
  return Response.json({ error: "gemini" }, { status: 502 });
}

function hasFood(result: IngestResult) {
  return result.products.length > 0 || result.recipe !== null;
}

export async function POST(request: Request) {
  const force = forceOllamaFallback();
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!force && (!apiKey || !model)) {
    return Response.json({ error: "config" }, { status: 500 });
  }

  const guard = await requireApiUser("ingest-link");
  if (isGuardFail(guard)) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_url" }, { status: 400 });
  }
  const record = asRecord(body);
  const locale = parseLocale(record?.locale);
  const rawUrl = asString(record?.url);
  if (!locale) {
    return Response.json({ error: "invalid_locale" }, { status: 400 });
  }
  if (!rawUrl) {
    return Response.json({ error: "invalid_url" }, { status: 400 });
  }

  let pageUrl: URL;
  try {
    pageUrl = publicHttpUrl(rawUrl);
  } catch (error) {
    return failureResponse(error);
  }

  const ai = !force && apiKey ? new GoogleGenAI({ apiKey }) : null;
  const geminiModel = model ?? "";

  return enqueueJob(guard.supabase, guard.userId, "ingest-link", async () => {
  try {
    const result = await ingestPublicLink(pageUrl, locale, {
      fromYoutube: async (watch) => {
        if (!ai) throw new IngestFailure("gemini", "missing_gemini");
        const text = await generateIngestJson(ai, geminiModel, [
          { fileData: { fileUri: watch, mimeType: "video/mp4" } },
          { text: ingestPrompt(locale, "video") },
        ]);
        return parseIngestResult(JSON.parse(text));
      },
      fromMp4: async (filePath, caption) => {
        if (!ai) throw new IngestFailure("gemini", "missing_gemini");
        const text = await analyzeMp4Path(ai, geminiModel, filePath, locale, caption);
        return parseIngestResult(JSON.parse(text));
      },
      fromPageText: async (page) => {
        if (!ai) throw new IngestFailure("gemini", "missing_gemini");
        const text = await generateIngestJson(ai, geminiModel, [
          { text: `${ingestPrompt(locale, "page")}\n\n${page}` },
        ]);
        return parseIngestResult(JSON.parse(text));
      },
      fromFallbackText: async (page) => {
        const text = await generateOllamaJson(`${ingestPrompt(locale, "text")}\n\n${page}`, ingestJsonSchema);
        return parseIngestResult(JSON.parse(text));
      },
      hasContent: hasFood,
    });
    return Response.json(result);
  } catch (error) {
    return failureResponse(error);
  }
  });
}
