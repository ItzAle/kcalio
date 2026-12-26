import { asRecord, asString } from "@/lib/parse";
import type { Locale } from "@/lib/types";

const TIMEOUT_MS = 12_000;
const MAX_BYTES = 1_500_000;
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ANDROID_UA = "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip";

type CaptionTrack = {
  baseUrl: string;
  languageCode: string;
  kind: string;
};

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#(\d+);/g, (_, digits: string) => {
      const code = Number(digits);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    });
}

function extractAssignedJson(html: string, marker: string): unknown {
  const index = html.indexOf(marker);
  if (index < 0) return null;
  const start = html.indexOf("{", index + marker.length);
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let cursor = start; cursor < html.length; cursor += 1) {
    const char = html[cursor];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{") depth += 1;
    if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(start, cursor + 1)) as unknown;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

function captionTracksFromPlayer(player: unknown): CaptionTrack[] {
  const captions = asRecord(asRecord(player)?.captions);
  const renderer = asRecord(captions?.playerCaptionsTracklistRenderer);
  const rawTracks = Array.isArray(renderer?.captionTracks) ? renderer.captionTracks : [];
  return rawTracks.flatMap((item) => {
    const track = asRecord(item);
    const baseUrl = asString(track?.baseUrl);
    if (!baseUrl) return [];
    return [
      {
        baseUrl,
        languageCode: asString(track?.languageCode).toLowerCase(),
        kind: asString(track?.kind).toLowerCase(),
      },
    ];
  });
}

function pickCaptionTrack(tracks: CaptionTrack[], locale: Locale) {
  const preferred = locale === "es" ? ["es", "en"] : ["en", "es"];
  for (const language of preferred) {
    const manual = tracks.find(
      (track) => track.languageCode.startsWith(language) && track.kind !== "asr",
    );
    if (manual) return manual;
  }
  for (const language of preferred) {
    const automatic = tracks.find((track) => track.languageCode.startsWith(language));
    if (automatic) return automatic;
  }
  return tracks[0] ?? null;
}

function youtubeCaptionUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (host !== "youtube.com" && !host.endsWith(".youtube.com")) return null;
  url.searchParams.set("fmt", "json3");
  return url;
}

async function readLimited(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    const room = MAX_BYTES - total;
    const slice = value.byteLength > room ? value.slice(0, room) : value;
    chunks.push(slice);
    total += slice.byteLength;
    if (value.byteLength > room) {
      await reader.cancel().catch(() => undefined);
      break;
    }
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(
    Buffer.concat(chunks.map((chunk) => Buffer.from(chunk))),
  );
}

async function fetchText(url: URL, userAgent = BROWSER_UA) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      redirect: "follow",
      signal: controller.signal,
      headers: {
        Accept: "text/html,application/json,text/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        "User-Agent": userAgent,
      },
    });
    if (!response.ok) return "";
    return await readLimited(response);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

function videoIdFromWatchUrl(watchUrl: string) {
  try {
    const url = new URL(watchUrl);
    const id = url.searchParams.get("v") ?? "";
    return /^[\w-]{11}$/.test(id) ? id : "";
  } catch {
    return "";
  }
}

async function fetchInnertubePlayer(videoId: string, locale: Locale) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "User-Agent": ANDROID_UA,
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: "ANDROID",
            clientVersion: "20.10.38",
            androidSdkVersion: 30,
            hl: locale,
            gl: locale === "es" ? "ES" : "US",
          },
        },
        videoId,
      }),
    });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function transcriptFromTrack(track: CaptionTrack, userAgent: string) {
  const captionUrl = youtubeCaptionUrl(track.baseUrl);
  if (!captionUrl) return "";
  return parseTranscriptBody(await fetchText(captionUrl, userAgent)).slice(0, 16000);
}

function transcriptFromJson3(payload: unknown) {
  const events = Array.isArray(asRecord(payload)?.events) ? asRecord(payload)?.events : [];
  if (!Array.isArray(events)) return "";
  const parts: string[] = [];
  for (const event of events) {
    const segs = asRecord(event)?.segs;
    if (!Array.isArray(segs)) continue;
    for (const seg of segs) {
      const piece = asString(asRecord(seg)?.utf8).replace(/\n/g, " ");
      if (piece) parts.push(piece);
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

function transcriptFromXml(xml: string) {
  const parts = [...xml.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)].map((match) =>
    decodeEntities(match[1] ?? "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
  return parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function parseTranscriptBody(body: string) {
  const trimmed = body.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("{")) {
    try {
      return transcriptFromJson3(JSON.parse(trimmed) as unknown);
    } catch {
      return "";
    }
  }
  return transcriptFromXml(trimmed);
}

export async function fetchYoutubeTranscript(watchUrl: string, locale: Locale) {
  const videoId = videoIdFromWatchUrl(watchUrl);
  if (videoId) {
    const innertube = await fetchInnertubePlayer(videoId, locale);
    const innertubeTrack = pickCaptionTrack(captionTracksFromPlayer(innertube), locale);
    if (innertubeTrack) {
      const transcript = await transcriptFromTrack(innertubeTrack, ANDROID_UA);
      if (transcript) return transcript;
    }
  }

  let watch: URL;
  try {
    watch = new URL(watchUrl);
  } catch {
    return "";
  }
  const html = await fetchText(watch);
  if (!html) return "";
  const player =
    extractAssignedJson(html, "ytInitialPlayerResponse = ") ??
    extractAssignedJson(html, "ytInitialPlayerResponse=");
  const track = pickCaptionTrack(captionTracksFromPlayer(player), locale);
  if (!track) return "";
  return transcriptFromTrack(track, BROWSER_UA);
}
