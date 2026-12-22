import { GoogleGenAI } from "@google/genai";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IngestFailure } from "@/lib/gemini-ingest";
import { parseIngestResult, parseLocale } from "@/lib/ingest";
import { createClient } from "@/lib/supabase/server";
import { analyzeMp4Path } from "@/lib/video-file";

export const maxDuration = 60;

const MAX_BYTES = 50 * 1024 * 1024;

function failureResponse(error: unknown) {
  if (error instanceof IngestFailure) {
    const status = error.code === "model" || error.code === "busy" || error.code === "gemini" ? 502 : 500;
    return Response.json({ error: error.code }, { status });
  }
  const message = error instanceof Error ? error.message : "";
  console.error("ingest-video", message.slice(0, 500));
  const unavailable = message.includes("no longer available") || message.includes("NOT_FOUND");
  return Response.json({ error: unavailable ? "model" : "gemini" }, { status: 502 });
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

  const ai = new GoogleGenAI({ apiKey });
  let tempDir: string | undefined;

  try {
    tempDir = await mkdtemp(join(tmpdir(), "kcalio-"));
    const filePath = join(tempDir, "video.mp4");
    await writeFile(filePath, Buffer.from(await video.arrayBuffer()));

    const text = await analyzeMp4Path(ai, model, filePath, locale);
    return Response.json(parseIngestResult(JSON.parse(text)));
  } catch (error) {
    return failureResponse(error);
  } finally {
    if (tempDir) {
      await rm(tempDir, { recursive: true, force: true });
    }
  }
}
