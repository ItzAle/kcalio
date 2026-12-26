import { GoogleGenAI } from "@google/genai";
import { generateStructuredJson, IngestFailure, type IngestPart } from "@/lib/gemini-ingest";
import { navidadIngestPrompt, navidadIngestSchema, navidadJsonSchema } from "@/lib/gemini-navidad";
import { isChristmasSeason } from "@/lib/dates";
import { parseLocale } from "@/lib/ingest";
import { ingestPublicLink } from "@/lib/link-ingest";
import { LinkSourceError, publicHttpUrl } from "@/lib/link-source";
import { hasNavidadDishes, parseNavidadIngest, type NavidadIngestResult } from "@/lib/navidad-ingest";
import { forceOllamaFallback, generateOllamaJson } from "@/lib/ollama-fallback";
import { asRecord, asString } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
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
  console.error("ingest-navidad", message.slice(0, 500));
  return Response.json({ error: "gemini" }, { status: 502 });
}

async function readDish(ai: GoogleGenAI, model: string, parts: IngestPart[]) {
  const text = await generateStructuredJson(ai, model, parts, navidadIngestSchema);
  return parseNavidadIngest(JSON.parse(text));
}

export async function POST(request: Request) {
  if (!isChristmasSeason(new Date())) {
    return Response.json({ error: "unavailable" }, { status: 404 });
  }

  const force = forceOllamaFallback();
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!force && (!apiKey || !model)) {
    return Response.json({ error: "config" }, { status: 500 });
  }

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
  } catch {
    return Response.json({ error: "config" }, { status: 500 });
  }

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

  try {
    const result = await ingestPublicLink<NavidadIngestResult[]>(pageUrl, locale, {
      fromYoutube: (watch) => {
        if (!ai) throw new IngestFailure("gemini", "missing_gemini");
        return readDish(ai, geminiModel, [
          { fileData: { fileUri: watch, mimeType: "video/mp4" } },
          { text: navidadIngestPrompt(locale, "video") },
        ]);
      },
      fromMp4: async (filePath, caption) => {
        if (!ai) throw new IngestFailure("gemini", "missing_gemini");
        const text = await analyzeMp4Path(ai, geminiModel, filePath, locale, caption, {
          prompt: navidadIngestPrompt(locale, "video"),
          generate: (parts) => generateStructuredJson(ai, geminiModel, parts, navidadIngestSchema),
        });
        return parseNavidadIngest(JSON.parse(text));
      },
      fromPageText: (page) => {
        if (!ai) throw new IngestFailure("gemini", "missing_gemini");
        return readDish(ai, geminiModel, [{ text: `${navidadIngestPrompt(locale, "page")}\n\n${page}` }]);
      },
      fromFallbackText: async (page) => {
        const text = await generateOllamaJson(
          `${navidadIngestPrompt(locale, "text")}\n\n${page}`,
          navidadJsonSchema,
        );
        return parseNavidadIngest(JSON.parse(text));
      },
      hasContent: hasNavidadDishes,
    });
    if (!hasNavidadDishes(result)) {
      return Response.json({ error: "unreadable" }, { status: 400 });
    }
    return Response.json({ platos: result });
  } catch (error) {
    return failureResponse(error);
  }
}
