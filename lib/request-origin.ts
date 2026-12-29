import { headers } from "next/headers";

function isSafeHost(host: string) {
  return /^(?:[a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(?::\d+)?$/.test(host);
}

function firstHeaderValue(value: string | null) {
  if (!value) return null;
  const first = value.split(",")[0]?.trim() ?? "";
  return first || null;
}

function originFromUrl(value: string | null) {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!isSafeHost(parsed.host)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export async function requestOrigin() {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;

  const headerStore = await headers();
  const fromOrigin = originFromUrl(firstHeaderValue(headerStore.get("origin")));
  if (fromOrigin) return fromOrigin;

  const host = firstHeaderValue(headerStore.get("x-forwarded-host")) ?? firstHeaderValue(headerStore.get("host"));
  if (!host || !isSafeHost(host)) return "http://localhost:3000";

  const forwardedProto = firstHeaderValue(headerStore.get("x-forwarded-proto"));
  const proto = forwardedProto === "https" ? "https" : "http";
  return `${proto}://${host}`;
}
