import { GoogleGenAI } from "@google/genai";
import { generateIngestJson, ingestPrompt, IngestFailure } from "@/lib/gemini-ingest";
import { parseIngestResult, parseLocale, type IngestResult } from "@/lib/ingest";
import { ingestPublicLink } from "@/lib/link-ingest";
import { LinkSourceError, publicHttpUrl } from "@/lib/link-source";
import { asRecord, asString } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
import { analyzeMp4Path } from "@/lib/video-file";

export const maxDuration = 120;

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
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  if (!apiKey || !model) {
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

  const ai = new GoogleGenAI({ apiKey });

  try {
    const result = await ingestPublicLink(pageUrl, {
      fromYoutube: async (watch) => {
        const text = await generateIngestJson(ai, model, [
          { fileData: { fileUri: watch, mimeType: "video/mp4" } },
          { text: ingestPrompt(locale, "video") },
        ]);
        return parseIngestResult(JSON.parse(text));
      },
      fromMp4: async (filePath, caption) => {
        const text = await analyzeMp4Path(ai, model, filePath, locale, caption);
        return parseIngestResult(JSON.parse(text));
      },
      fromPageText: async (page) => {
        const text = await generateIngestJson(ai, model, [{ text: `${ingestPrompt(locale, "page")}\n\n${page}` }]);
        return parseIngestResult(JSON.parse(text));
      },
      hasContent: hasFood,
    });
    return Response.json(result);
  } catch (error) {
    return failureResponse(error);
  }
}
