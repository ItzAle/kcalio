import { asRecord } from "@/lib/parse";
import { supermarketKey } from "@/lib/supermarkets/normalize";
import { asArray, httpUrl, postalCode, readNumber, readRecord, readString } from "@/lib/supermarkets/http";
import type { NormalizedProduct } from "@/lib/supermarkets/types";
import { createClient } from "@/lib/supabase/server";

const TRACCE_BASE = "https://api-b2b.tracce.es";
const SEARCH_LIMIT = 3;
const MIN_INTERVAL_MS = 1100;
export const TRACCE_FALLBACK_STORES = ["alcampo", "dia", "elcorteingles"] as const;

let lastCallAt = 0;
let requestChain: Promise<unknown> = Promise.resolve();

function apiKey() {
  return process.env.TRACCE_API_KEY?.trim() ?? "";
}

function unitLabel(value: string): string | null {
  const unit = value.trim().toLowerCase();
  if (!unit) return null;
  if (unit === "l" || unit === "lt") return "L";
  return unit;
}

async function wait(ms: number, signal: AbortSignal) {
  if (ms <= 0) return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => resolve(), ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function enqueueTracce<T>(task: () => Promise<T>) {
  const run = requestChain.then(task, task);
  requestChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function persistTracceSlot(signal: AbortSignal) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("esperar_cupo_tracce", {
      p_min_interval_ms: MIN_INTERVAL_MS,
    });
    if (!error && typeof data === "number" && data > 0) {
      await wait(data, signal);
      return;
    }
  } catch {
    // Fall back to the in-process interval when the database slot is unavailable.
  }
  const elapsed = Date.now() - lastCallAt;
  if (elapsed < MIN_INTERVAL_MS) await wait(MIN_INTERVAL_MS - elapsed, signal);
  lastCallAt = Date.now();
}

async function tracceFetch(path: string, key: string, signal: AbortSignal) {
  await persistTracceSlot(signal);
  return fetch(`${TRACCE_BASE}${path}`, {
    method: "GET",
    headers: {
      Accept: "application/json",
      "X-Api-Key": key,
    },
    signal,
    cache: "no-store",
  });
}

async function tracceGet(path: string, key: string, signal: AbortSignal): Promise<unknown> {
  return enqueueTracce(async () => {
    const response = await tracceFetch(path, key, signal);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return response.json() as Promise<unknown>;
  });
}

function mapProduct(product: Record<string, unknown>, priceRow: Record<string, unknown>): NormalizedProduct | null {
  const supermarket = supermarketKey(readString(product, "supermarketId"));
  const productName = readString(product, "name");
  const price = readNumber(priceRow, "unitPrice");
  if (!supermarket || !productName || price === null || price < 0) return null;
  if (priceRow.isAvailable === false) return null;
  const pricePerUnit = readNumber(priceRow, "referencePrice") ?? readNumber(priceRow, "bulkPrice");
  return {
    supermarket,
    productName,
    price,
    pricePerUnit: pricePerUnit !== null && pricePerUnit >= 0 ? pricePerUnit : null,
    unit: unitLabel(readString(priceRow, "referenceFormat") || readString(product, "referenceFormat")),
    imageUrl: httpUrl(readString(product, "imageUrl")),
    productUrl: httpUrl(readString(product, "url")),
    source: "tracce",
  };
}

async function searchStore(query: string, supermarket: string, key: string, signal: AbortSignal) {
  const payload = await tracceGet(
    `/v1/products?q=${encodeURIComponent(query)}&supermarket=${encodeURIComponent(supermarket)}&limit=${SEARCH_LIMIT}`,
    key,
    signal,
  );
  const record = asRecord(payload);
  return (record ? asArray(record.data) : []).flatMap((item) => {
    const product = asRecord(item);
    if (!product || product.isAvailable === false) return [];
    return [product];
  });
}

async function priceForProduct(product: Record<string, unknown>, postal: string, key: string, signal: AbortSignal) {
  const productId = readString(product, "id");
  if (!productId) return null;
  const payload = await tracceGet(
    `/v1/products/${encodeURIComponent(productId)}/prices?postalCode=${encodeURIComponent(postal)}`,
    key,
    signal,
  );
  const record = asRecord(payload);
  const rows = record ? asArray(record.data) : [];
  const priceRow = asRecord(rows[0]) ?? readRecord(record, "data");
  if (!priceRow) return null;
  return mapProduct(product, priceRow);
}

export async function searchTracce(
  query: string,
  signal: AbortSignal,
  stores: readonly string[] = TRACCE_FALLBACK_STORES,
): Promise<NormalizedProduct[]> {
  const key = apiKey();
  if (!key || stores.length === 0) return [];

  const postal = postalCode();
  const products: NormalizedProduct[] = [];

  try {
    for (const supermarket of stores) {
      if (signal.aborted) break;
      let catalog: Record<string, unknown>[] = [];
      try {
        catalog = await searchStore(query, supermarket, key, signal);
      } catch (error) {
        if (signal.aborted) break;
        const message = error instanceof Error ? error.message : "unknown";
        console.warn("supermarket-adapter tracce", message.slice(0, 200));
        continue;
      }
      for (const product of catalog) {
        if (signal.aborted) break;
        try {
          const mapped = await priceForProduct(product, postal, key, signal);
          if (mapped) products.push(mapped);
        } catch (error) {
          if (signal.aborted) break;
          const message = error instanceof Error ? error.message : "unknown";
          console.warn("supermarket-adapter tracce", message.slice(0, 200));
        }
      }
    }
  } catch (error) {
    if (!signal.aborted) {
      const message = error instanceof Error ? error.message : "unknown";
      console.warn("supermarket-adapter tracce", message.slice(0, 200));
    }
  }

  return products;
}
