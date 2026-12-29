import { LinkSourceError, fetchPublicPageText, publicHttpUrl } from "@/lib/link-source";
import { transcribeMp4 } from "@/lib/whisper";
import { fetchYoutubeTranscript } from "@/lib/youtube-transcript";
import type { Locale } from "@/lib/types";

export const MIN_FALLBACK_TEXT = 40;

export function combineSourceText(parts: Array<string | null | undefined>) {
  return parts
    .map((part) => part?.trim() ?? "")
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 24000);
}

export function requireFallbackText(text: string, source: string) {
  if (text.trim().length >= MIN_FALLBACK_TEXT) return text.trim();
  console.warn(`[kcalio] Ollama fallback aborted: insufficient source text for ${source}.`);
  throw new LinkSourceError("unreadable");
}

export async function youtubeFallbackText(watchUrl: string, locale: Locale) {
  const [page, transcript] = await Promise.all([
    fetchPublicPageText(publicHttpUrl(watchUrl)).catch(() => ""),
    fetchYoutubeTranscript(watchUrl, locale),
  ]);
  return requireFallbackText(
    combineSourceText([page, transcript ? `transcript:\n${transcript}` : ""]),
    "youtube",
  );
}

export async function mp4FallbackText(filePath: string | null, caption: string, source: string) {
  if (caption.trim().length >= MIN_FALLBACK_TEXT) {
    return caption.trim();
  }
  const transcript = filePath ? await transcribeMp4(filePath) : "";
  return requireFallbackText(
    combineSourceText([
      caption ? `caption:\n${caption}` : "",
      transcript ? `transcript:\n${transcript}` : "",
    ]),
    source,
  );
}
