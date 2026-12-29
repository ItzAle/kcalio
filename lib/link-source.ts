import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const MAX_REDIRECTS = 4;
const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 12_000;
const MIN_TEXT = 40;

export class LinkSourceError extends Error {
  readonly code: "invalid_url" | "unreadable" | "too_large";

  constructor(code: "invalid_url" | "unreadable" | "too_large") {
    super(code);
    this.code = code;
  }
}

export function publicHttpUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new LinkSourceError("invalid_url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new LinkSourceError("invalid_url");
  }
  if (url.username || url.password || raw.trim().length > 2000) {
    throw new LinkSourceError("invalid_url");
  }
  if (isBlockedHost(url.hostname)) {
    throw new LinkSourceError("invalid_url");
  }
  return url;
}

export { youtubeWatchUrl } from "@/lib/recipe-link";

function hostnameOf(hostname: string) {
  return hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
}

function ipv4Octets(host: string) {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return null;
  const octets = match.slice(1).map((part) => Number(part));
  if (octets.some((part) => part > 255)) return null;
  return octets;
}

export function isBlockedIp(address: string) {
  const host = hostnameOf(address);
  const mapped = host.match(/^:ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i) ?? host.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mapped?.[1]) return isBlockedIp(mapped[1]);
  if (host.includes(":")) {
    const normalized = host.split("%")[0] ?? host;
    if (normalized === "::1" || normalized === "::") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd") || normalized.startsWith("fe80")) return true;
    if (normalized.startsWith("ff")) return true;
    return false;
  }
  const octets = ipv4Octets(host);
  if (!octets) return true;
  const [a, b] = octets;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isBlockedHost(hostname: string) {
  const host = hostnameOf(hostname);
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "metadata.google.internal" || host === "metadata.internal" || host === "metadata") return true;
  if (isIP(host)) return isBlockedIp(host);
  return false;
}

export async function assertPublicResolvedUrl(url: URL) {
  if (isBlockedHost(url.hostname) || (url.protocol !== "http:" && url.protocol !== "https:")) {
    throw new LinkSourceError("invalid_url");
  }
  const host = hostnameOf(url.hostname);
  if (isIP(host)) {
    if (isBlockedIp(host)) throw new LinkSourceError("invalid_url");
    return;
  }
  let records: { address: string }[];
  try {
    records = await lookup(host, { all: true, verbatim: true });
  } catch {
    throw new LinkSourceError("unreadable");
  }
  if (records.length === 0 || records.some((record) => isBlockedIp(record.address))) {
    throw new LinkSourceError("invalid_url");
  }
}

function attr(tag: string, name: string) {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
  return decodeEntities(match?.[2] ?? match?.[3] ?? "");
}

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

function youtubeDescription(html: string) {
  const match = html.match(/"shortDescription":"((?:\\.|[^"\\])*)"/);
  if (!match?.[1]) return "";
  try {
    const parsed: unknown = JSON.parse(`"${match[1]}"`);
    return typeof parsed === "string" ? parsed : "";
  } catch {
    return "";
  }
}

export function pageToPromptText(html: string) {
  const metas: string[] = [];
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const key = attr(tag, "property") || attr(tag, "name");
    const content = attr(tag, "content");
    if (!key || !content) continue;
    if (/^(og:title|og:description|description|twitter:title|twitter:description)$/i.test(key)) {
      metas.push(`${key}: ${content}`);
    }
  }
  const title = decodeEntities(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const jsonLd = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1]?.trim() ?? "")
    .filter(Boolean)
    .join("\n")
    .slice(0, 8000);
  const description = youtubeDescription(html).trim();
  const visible = decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16000);
  return [
    title ? `title: ${title}` : "",
    metas.join("\n"),
    description ? `video description:\n${description.slice(0, 6000)}` : "",
    jsonLd ? `json-ld:\n${jsonLd}` : "",
    visible ? `text:\n${visible}` : "",
  ]
    .filter(Boolean)
    .join("\n\n")
    .slice(0, 24000);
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
  const buffer = Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  return new TextDecoder("utf-8", { fatal: false }).decode(buffer);
}

export async function fetchPublicPageText(start: URL) {
  let current = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublicResolvedUrl(current);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
          "User-Agent": "FATFIT/1.0 (recipe ingest)",
        },
      });
    } catch {
      throw new LinkSourceError("unreadable");
    } finally {
      clearTimeout(timer);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new LinkSourceError("unreadable");
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) throw new LinkSourceError("unreadable");
    const type = (response.headers.get("content-type") ?? "").toLowerCase();
    if (type && !type.includes("text/") && !type.includes("json") && !type.includes("xml")) {
      throw new LinkSourceError("unreadable");
    }
    const html = await readLimited(response);
    const text = pageToPromptText(html);
    if (text.trim().length < MIN_TEXT) throw new LinkSourceError("unreadable");
    return text;
  }
  throw new LinkSourceError("unreadable");
}
