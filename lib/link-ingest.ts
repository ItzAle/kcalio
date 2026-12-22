import { rm } from "node:fs/promises";
import { IngestFailure } from "@/lib/gemini-ingest";
import { fetchPublicPageText, LinkSourceError, publicHttpUrl, youtubeWatchUrl } from "@/lib/link-source";
import { isTiktokPageUrl, loadTiktokMedia } from "@/lib/tiktok";

export type LinkIngestHandlers<T> = {
  fromYoutube: (watchUrl: string) => Promise<T>;
  fromMp4: (filePath: string, caption: string) => Promise<T>;
  fromPageText: (page: string) => Promise<T>;
  hasContent: (result: T) => boolean;
};

export async function ingestPublicLink<T>(pageUrl: URL, handlers: LinkIngestHandlers<T>): Promise<T> {
  if (isTiktokPageUrl(pageUrl)) {
    const media = await loadTiktokMedia(pageUrl);
    try {
      if (media.filePath) {
        try {
          const parsed = await handlers.fromMp4(media.filePath, media.caption);
          if (handlers.hasContent(parsed) || media.caption.trim().length < 40) return parsed;
        } catch (error) {
          if (!media.caption.trim() || (error instanceof IngestFailure && error.code === "model")) throw error;
          const detail = error instanceof IngestFailure ? error.detail : error instanceof Error ? error.message : "";
          console.error("ingest-link tiktok video", detail.slice(0, 300));
        }
      }
      if (media.caption.trim().length >= 40) {
        return handlers.fromPageText(media.caption);
      }
      throw new LinkSourceError("unreadable");
    } finally {
      if (media.tempDir) await rm(media.tempDir, { recursive: true, force: true });
    }
  }

  const watch = youtubeWatchUrl(pageUrl);
  if (watch) {
    try {
      return await handlers.fromYoutube(watch);
    } catch (error) {
      if (!(error instanceof IngestFailure) || error.code !== "gemini") throw error;
      console.error("ingest-link youtube fallback", error.detail.slice(0, 300));
    }
  }

  const page = await fetchPublicPageText(watch ? publicHttpUrl(watch) : pageUrl);
  return handlers.fromPageText(page);
}
