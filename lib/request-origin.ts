import { headers } from "next/headers";

export const PRODUCTION_SITE_ORIGIN = "https://fatfit.es";

type HeaderReader = {
  get(name: string): string | null;
};

function isSafeHost(host: string) {
  return /^(?:[a-zA-Z0-9.-]+|\[[0-9a-fA-F:]+\])(?::\d+)?$/.test(host);
}

function firstHeaderValue(value: string | null) {
  if (!value) return null;
  const first = value.split(",")[0]?.trim() ?? "";
  return first || null;
}

function hostnameOf(host: string) {
  return host.replace(/:\d+$/, "").replace(/^\[|\]$/g, "").toLowerCase();
}

function isLoopbackHost(host: string) {
  const hostname = hostnameOf(host);
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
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

function originFromHost(host: string, proto: string | null) {
  const protocol = proto === "http" || proto === "https" ? proto : isLoopbackHost(host) ? "http" : "https";
  return `${protocol}://${host}`;
}

export function originFromHeaderReader(headerStore: HeaderReader) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;

  const fromOrigin = originFromUrl(firstHeaderValue(headerStore.get("origin")));
  if (fromOrigin) {
    const originHost = new URL(fromOrigin).host;
    if (!isLoopbackHost(originHost) || process.env.NODE_ENV !== "production") {
      return fromOrigin;
    }
  }

  const host =
    firstHeaderValue(headerStore.get("x-forwarded-host")) ?? firstHeaderValue(headerStore.get("host"));
  const forwardedProto = firstHeaderValue(headerStore.get("x-forwarded-proto"));
  if (host && isSafeHost(host) && !isLoopbackHost(host)) {
    return originFromHost(host, forwardedProto);
  }

  if (process.env.NODE_ENV === "production") return PRODUCTION_SITE_ORIGIN;
  if (host && isSafeHost(host)) return originFromHost(host, forwardedProto);
  return "http://localhost:3000";
}

export function originFromRequest(request: { headers: HeaderReader }) {
  return originFromHeaderReader(request.headers);
}

export async function requestOrigin() {
  return originFromHeaderReader(await headers());
}
