import { asRecord } from "@/lib/parse";
import {
  BROWSER_USER_AGENT,
  fetchJson,
  httpUrl,
  postalCode,
  readNumber,
  readRecord,
  readString,
} from "@/lib/supermarkets/http";
import type { NormalizedProduct } from "@/lib/supermarkets/types";

const POSTAL_URL = "https://tienda.mercadona.es/api/postal-codes/actions/change-pc/";
const SEARCH_URL = "https://tornillos.mercadona.es/search";

let warehouseCache: { postal: string; warehouse: string } | null = null;

function unitLabel(value: string): string | null {
  const unit = value.trim().toLowerCase();
  if (!unit) return null;
  if (unit === "l" || unit === "lt") return "L";
  if (unit === "kg" || unit === "g" || unit === "ud") return unit;
  return unit;
}

function mapHit(value: unknown): NormalizedProduct | null {
  const hit = asRecord(value);
  if (!hit) return null;
  const productName = readString(hit, "display_name");
  const prices = readRecord(hit, "price_instructions");
  const price = readNumber(prices, "unit_price");
  if (!productName || price === null || price < 0) return null;
  const pricePerUnit = readNumber(prices, "reference_price") ?? readNumber(prices, "bulk_price");
  const unit = unitLabel(readString(prices, "reference_format") || readString(prices, "size_format"));
  const imageUrl = httpUrl(readString(hit, "thumbnail"));
  const productUrl = httpUrl(readString(hit, "share_url"));
  return {
    supermarket: "mercadona",
    productName,
    price,
    pricePerUnit: pricePerUnit !== null && pricePerUnit >= 0 ? pricePerUnit : null,
    unit,
    imageUrl,
    productUrl,
    source: "mercadona_direct",
  };
}

async function resolveWarehouse(signal: AbortSignal) {
  const postal = postalCode();
  if (warehouseCache && warehouseCache.postal === postal) return warehouseCache.warehouse;

  const headers = new Headers({
    "content-type": "application/json",
    Accept: "application/json",
    "User-Agent": BROWSER_USER_AGENT,
  });
  const response = await fetch(POSTAL_URL, {
    method: "PUT",
    headers,
    body: JSON.stringify({ new_postal_code: postal }),
    signal,
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const warehouse = response.headers.get("x-customer-wh")?.trim() || "mad3";
  warehouseCache = { postal, warehouse };
  return warehouse;
}

export async function searchMercadona(query: string, signal: AbortSignal): Promise<NormalizedProduct[]> {
  const warehouse = await resolveWarehouse(signal);
  const payload = await fetchJson(
    SEARCH_URL,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "https://tienda.mercadona.es",
        "User-Agent": BROWSER_USER_AGENT,
      },
      body: JSON.stringify({ query, wh: warehouse, lang: "es" }),
    },
    signal,
  );
  const record = asRecord(payload);
  const hits = record && Array.isArray(record.hits) ? record.hits : [];
  return hits.flatMap((hit) => {
    const product = mapHit(hit);
    return product ? [product] : [];
  }).slice(0, 12);
}
