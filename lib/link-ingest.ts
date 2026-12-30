import { rm } from "node:fs/promises";
import { mp4FallbackText, requireFallbackText, youtubeFallbackText } from "@/lib/fallback-text";
import { geminiFallbackReason, IngestFailure, type GeminiFallbackReason } from "@/lib/gemini-ingest";
import { fetchPublicPageText, LinkSourceError, publicHttpUrl, youtubeWatchUrl } from "@/lib/link-source";
import { forceOllamaFallback, warnOllamaFallback, type OllamaFallbackReason } from "@/lib/ollama-fallback";
import { isTiktokPageUrl, loadTiktokMedia } from "@/lib/tiktok";
import type { Locale } from "@/lib/types";

export type LinkIngestHandlers<T> = {
  fromYoutube: (watchUrl: string) => Promise<T>;
  fromMp4: (filePath: string, caption: string) => Promise<T>;
  fromPageText: (page: string) => Promise<T>;
  fromFallbackText: (page: string) => Promise<T>;
  hasContent: (result: T) => boolean;
};

function fallbackReason(error: unknown): GeminiFallbackReason | null {
  return geminiFallbackReason(error);
}

async function fallbackFromTiktok<T>(
  filePath: string | null,
  caption: string,
  handlers: LinkIngestHandlers<T>,
  reason: OllamaFallbackReason,
) {
  warnOllamaFallback("tiktok", reason);
  const text = await mp4FallbackText(filePath, caption, "tiktok");
  return handlers.fromFallbackText(text);
}

async function fallbackFromYoutube<T>(
  watch: string,
  locale: Locale,
  handlers: LinkIngestHandlers<T>,
  reason: OllamaFallbackReason,
) {
  warnOllamaFallback("youtube", reason);
  const text = await youtubeFallbackText(watch, locale);
  return handlers.fromFallbackText(text);
}

async function fallbackFromPage<T>(page: string, handlers: LinkIngestHandlers<T>, reason: OllamaFallbackReason) {
  warnOllamaFallback("page", reason);
  return handlers.fromFallbackText(requireFallbackText(page, "page"));
}

export async function ingestPublicLink<T>(
  pageUrl: URL,
  locale: Locale,
  handlers: LinkIngestHandlers<T>,
): Promise<T> {
  const force = forceOllamaFallback();

  if (isTiktokPageUrl(pageUrl)) {
    const media = await loadTiktokMedia(pageUrl);
    try {
      if (force) {
        return await fallbackFromTiktok(media.filePath, media.caption, handlers, "force");
      }
      if (media.filePath) {
        try {
          const parsed = await handlers.fromMp4(media.filePath, media.caption);
          if (handlers.hasContent(parsed) || media.caption.trim().length < 40) return parsed;
        } catch (error) {
          const reason = fallbackReason(error);
          if (reason) {
            return await fallbackFromTiktok(media.filePath, media.caption, handlers, reason);
          }
          if (!media.caption.trim() || (error instanceof IngestFailure && error.code === "model")) throw error;
          const detail = error instanceof IngestFailure ? error.detail : error instanceof Error ? error.message : "";
          console.error("ingest-link tiktok video", detail.slice(0, 300));
        }
      }
      if (media.caption.trim().length >= 40) {
        try {
          return await handlers.fromPageText(media.caption);
        } catch (error) {
          const reason = fallbackReason(error);
          if (reason) {
            return await fallbackFromTiktok(media.filePath, media.caption, handlers, reason);
          }
          throw error;
        }
      }
      throw new LinkSourceError("unreadable");
    } finally {
      if (media.tempDir) await rm(media.tempDir, { recursive: true, force: true });
    }
  }

  const watch = youtubeWatchUrl(pageUrl);
  if (watch) {
    if (force) {
      return fallbackFromYoutube(watch, locale, handlers, "force");
    }
    try {
      return await handlers.fromYoutube(watch);
    } catch (error) {
      const reason = fallbackReason(error);
      if (reason) {
        return fallbackFromYoutube(watch, locale, handlers, reason);
      }
      if (!(error instanceof IngestFailure) || error.code !== "gemini") throw error;
      console.error("ingest-link youtube fallback", error.detail.slice(0, 300));
    }
  }

  const page = await fetchPublicPageText(watch ? publicHttpUrl(watch) : pageUrl);
  if (force) {
    return fallbackFromPage(page, handlers, "force");
  }
  try {
    return await handlers.fromPageText(page);
  } catch (error) {
    const reason = fallbackReason(error);
    if (reason) {
      return fallbackFromPage(page, handlers, reason);
    }
    throw error;
  }
}
