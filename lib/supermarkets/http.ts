import { asRecord } from "@/lib/parse";

export const ADAPTER_TIMEOUT_MS = 4000;
export const ADAPTER_TIMEOUTS: Record<string, number> = {
  mercadona: 4000,
  tracce: 20000,
  superfudis: 8000,
  open_prices: 8000,
};
export const KCALIO_USER_AGENT = "KCalio/1.0 (supermarket price compare; +https://kcalio.app)";
export const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export async function fetchJson(
  url: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<unknown> {
  const headers = new Headers(init.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  const response = await fetch(url, { ...init, headers, signal, cache: "no-store" });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("json")) {
    throw new Error("invalid json");
  }
  return response.json() as Promise<unknown>;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function readString(record: Record<string, unknown> | null, key: string) {
  if (!record) return "";
  const value = record[key];
  return typeof value === "string" ? value.trim() : "";
}

export function readNumber(record: Record<string, unknown> | null, key: string): number | null {
  if (!record) return null;
  const value = record[key];
  const numeric = typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
  return Number.isFinite(numeric) ? numeric : null;
}

export function readRecord(record: Record<string, unknown> | null, key: string) {
  if (!record) return null;
  return asRecord(record[key]);
}

export function httpUrl(value: string): string | null {
  if (value.startsWith("https://") || value.startsWith("http://")) return value;
  return null;
}

export function postalCode() {
  const raw = process.env.MERCADONA_POSTAL_CODE?.trim() ?? "";
  return /^\d{5}$/.test(raw) ? raw : "28001";
}
