import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assertPublicResolvedUrl, pageToPromptText, LinkSourceError, publicHttpUrl } from "@/lib/link-source";
import { asNumber, asRecord, asString } from "@/lib/parse";

const PAGE_BYTES = 2_000_000;
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
const PAGE_TIMEOUT_MS = 12_000;
const VIDEO_TIMEOUT_MS = 25_000;
const MAX_REDIRECTS = 4;
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const VIDEO_HOSTS = [
  "tiktok.com",
  "tiktokcdn.com",
  "tiktokcdn-eu.com",
  "tiktokcdn-us.com",
  "tiktokv.com",
  "tiktokv.eu",
  "byteoversea.com",
  "ibyteimg.com",
  "muscdn.com",
];

export type TiktokMedia = {
  caption: string;
  tempDir: string | null;
  filePath: string | null;
};

type VideoCandidate = {
  url: string;
  size: number;
};

export function isTiktokPageUrl(url: URL) {
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return host === "tiktok.com" || host.endsWith(".tiktok.com");
}

function hostMatches(hostname: string, suffixes: string[]) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return suffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

function assertHttpsHost(raw: string, suffixes: string[]) {
  const url = publicHttpUrl(raw);
  if (url.protocol !== "https:" || !hostMatches(url.hostname, suffixes)) {
    throw new LinkSourceError("invalid_url");
  }
  return url;
}

function absorbCookies(response: Response, jar: Map<string, string>) {
  const headers = response.headers as Headers & { getSetCookie?: () => string[] };
  for (const row of headers.getSetCookie?.() ?? []) {
    const pair = row.split(";")[0]?.trim() ?? "";
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
  }
}

function cookieHeader(jar: Map<string, string>) {
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function readLimited(response: Response, maxBytes: number) {
  const reader = response.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Buffer[] = [];
  let total = 0;
  while (total <= maxBytes) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

function pushCandidate(list: VideoCandidate[], url: string, size: number) {
  const clean = url.replace(/\\u0026/g, "&").replace(/&amp;/g, "&").trim();
  if (!clean.startsWith("https://")) return;
  if (list.some((item) => item.url === clean)) return;
  list.push({ url: clean, size: size > 0 ? size : 0 });
}

export function tiktokMediaFromHtml(html: string): { caption: string; videos: VideoCandidate[] } {
  const match = html.match(
    /id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/,
  );
  let caption = "";
  const videos: VideoCandidate[] = [];
  if (match?.[1]) {
    try {
      const data = JSON.parse(match[1]) as unknown;
      const detail = asRecord(asRecord(asRecord(data)?.__DEFAULT_SCOPE__)?.["webapp.video-detail"]);
      const item = asRecord(asRecord(detail?.itemInfo)?.itemStruct);
      const video = asRecord(item?.video);
      caption = asString(item?.desc);
      const declared = video ? asNumber(video.size) : 0;
      if (video) {
        pushCandidate(videos, asString(video.playAddr), declared);
        pushCandidate(videos, asString(video.downloadAddr), 0);
        const bitrates = Array.isArray(video.bitrateInfo) ? video.bitrateInfo : [];
        for (const entry of bitrates) {
          const play = asRecord(asRecord(entry)?.PlayAddr);
          const urls = Array.isArray(play?.UrlList) ? play.UrlList : [];
          for (const url of urls) pushCandidate(videos, asString(url), 0);
        }
      }
    } catch {
      caption = "";
    }
  }
  if (caption.trim().length < 40) {
    const page = pageToPromptText(html);
    caption = [caption.trim(), page].filter(Boolean).join("\n\n").slice(0, 24000);
  }
  return { caption: caption.trim(), videos };
}

async function fetchPage(start: URL) {
  let current = start;
  const jar = new Map<string, string>();
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    if (!isTiktokPageUrl(current)) throw new LinkSourceError("invalid_url");
    await assertPublicResolvedUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PAGE_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "text/html,application/xhtml+xml",
          "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
          "User-Agent": BROWSER_UA,
          Cookie: cookieHeader(jar),
        },
      });
    } catch {
      throw new LinkSourceError("unreadable");
    } finally {
      clearTimeout(timer);
    }
    absorbCookies(response, jar);
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location) throw new LinkSourceError("unreadable");
      current = assertHttpsHost(new URL(location, current).toString(), ["tiktok.com"]);
      continue;
    }
    if (!response.ok) throw new LinkSourceError("unreadable");
    const type = (response.headers.get("content-type") ?? "").toLowerCase();
    if (type && !type.includes("text/") && !type.includes("html")) {
      throw new LinkSourceError("unreadable");
    }
    const buffer = await readLimited(response, PAGE_BYTES);
    if (!buffer) throw new LinkSourceError("unreadable");
    const html = new TextDecoder("utf-8", { fatal: false }).decode(buffer);
    return { pageUrl: current, html, cookie: cookieHeader(jar) };
  }
  throw new LinkSourceError("unreadable");
}

async function downloadMp4(rawUrl: string, referer: string, cookie: string, dest: string) {
  let current = assertHttpsHost(rawUrl, VIDEO_HOSTS);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicResolvedUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), VIDEO_TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "*/*",
          "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
          Origin: "https://www.tiktok.com",
          Referer: referer,
          "Sec-Fetch-Dest": "video",
          "Sec-Fetch-Mode": "no-cors",
          "Sec-Fetch-Site": "same-site",
          "User-Agent": BROWSER_UA,
          Cookie: cookie,
        },
      });
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      await response.body?.cancel().catch(() => undefined);
      if (!location) return false;
      try {
        current = assertHttpsHost(new URL(location, current).toString(), VIDEO_HOSTS);
      } catch {
        return false;
      }
      continue;
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return false;
    }
    const type = (response.headers.get("content-type") ?? "").toLowerCase();
    if (type.includes("text/") || type.includes("html") || type.includes("json")) {
      await response.body?.cancel().catch(() => undefined);
      return false;
    }
    const declared = Number(response.headers.get("content-length") ?? "0");
    if (Number.isFinite(declared) && declared > MAX_VIDEO_BYTES) {
      await response.body?.cancel().catch(() => undefined);
      return false;
    }
    const buffer = await readLimited(response, MAX_VIDEO_BYTES);
    if (!buffer || buffer.length < 1024 || buffer.subarray(4, 8).toString("ascii") !== "ftyp") {
      return false;
    }
    await writeFile(dest, buffer);
    return true;
  }
  return false;
}

export async function loadTiktokMedia(start: URL): Promise<TiktokMedia> {
  const page = await fetchPage(start);
  const parsed = tiktokMediaFromHtml(page.html);
  const usable = parsed.videos.filter((video) => video.size === 0 || video.size <= MAX_VIDEO_BYTES);
  const oversized = parsed.videos.length > 0 && usable.length === 0;
  let tempDir: string | null = null;
  let filePath: string | null = null;
  try {
    for (const video of usable.slice(0, 3)) {
      tempDir = tempDir ?? (await mkdtemp(join(tmpdir(), "kcalio-tiktok-")));
      const dest = join(tempDir, "video.mp4");
      let saved = false;
      try {
        saved = await downloadMp4(video.url, page.pageUrl.toString(), page.cookie, dest);
      } catch (error) {
        if (!(error instanceof LinkSourceError) || error.code !== "invalid_url") throw error;
      }
      if (saved) {
        filePath = dest;
        break;
      }
    }
  } catch (error) {
    if (tempDir) await rm(tempDir, { recursive: true, force: true });
    throw error;
  }
  if (!filePath && tempDir) {
    await rm(tempDir, { recursive: true, force: true });
    tempDir = null;
  }
  if (!filePath && oversized && parsed.caption.length < 40) {
    throw new LinkSourceError("too_large");
  }
  if (!filePath && parsed.caption.length < 40) {
    throw new LinkSourceError("unreadable");
  }
  return { caption: parsed.caption, tempDir, filePath };
}
