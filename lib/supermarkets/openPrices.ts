import { asRecord } from "@/lib/parse";
import { normalizeSearchQuery, supermarketKey } from "@/lib/supermarkets/normalize";
import {
  BROWSER_USER_AGENT,
  asArray,
  fetchJson,
  httpUrl,
  readNumber,
  readRecord,
  readString,
} from "@/lib/supermarkets/http";
import type { NormalizedProduct } from "@/lib/supermarkets/types";

const OFF_SEARCH_URLS = [
  "https://es.openfoodfacts.org/cgi/search.pl",
  "https://world.openfoodfacts.org/cgi/search.pl",
];
const OPEN_PRICES = "https://prices.openfoodfacts.org/api/v1/prices";

function unitFromProduct(product: Record<string, unknown> | null): { quantity: number | null; unit: string | null } {
  const quantity = readNumber(product, "product_quantity");
  const rawUnit = readString(product, "product_quantity_unit").toLowerCase();
  if (quantity === null || quantity <= 0 || !rawUnit) return { quantity: null, unit: null };
  if (rawUnit === "g") return { quantity: quantity / 1000, unit: "kg" };
  if (rawUnit === "kg") return { quantity, unit: "kg" };
  if (rawUnit === "ml") return { quantity: quantity / 1000, unit: "L" };
  if (rawUnit === "l") return { quantity, unit: "L" };
  return { quantity, unit: rawUnit };
}

function mapPrice(value: unknown): NormalizedProduct | null {
  const row = asRecord(value);
  if (!row) return null;
  const product = readRecord(row, "product");
  const location = readRecord(row, "location");
  const productName =
    readString(product, "product_name") || readString(row, "product_name") || readString(product, "code");
  const price = readNumber(row, "price");
  if (!productName || price === null || price < 0) return null;
  const supermarket =
    supermarketKey(readString(location, "osm_brand") || readString(location, "osm_name")) || "openprices";
  const measure = unitFromProduct(product);
  const pricePerUnit =
    measure.quantity && measure.quantity > 0 ? Math.round((price / measure.quantity) * 1000) / 1000 : null;
  const code = readString(row, "product_code") || readString(product, "code");
  return {
    supermarket,
    productName,
    price,
    pricePerUnit,
    unit: measure.unit,
    imageUrl: httpUrl(readString(product, "image_url")),
    productUrl: code ? `https://prices.openfoodfacts.org/products/${encodeURIComponent(code)}` : null,
    source: "open_prices",
  };
}

function nameMatches(productName: string, query: string) {
  const haystack = normalizeSearchQuery(productName);
  const tokens = query.split(" ").filter((token) => token.length > 2);
  if (tokens.length === 0) return haystack.includes(query);
  return tokens.every((token) => haystack.includes(token));
}

async function fetchOffSearch(url: string, signal: AbortSignal) {
  try {
    return await fetchJson(url, { method: "GET", headers: { "User-Agent": BROWSER_USER_AGENT } }, signal);
  } catch (error) {
    if (signal.aborted) throw error;
    await new Promise((resolve) => setTimeout(resolve, 400));
    return fetchJson(url, { method: "GET", headers: { "User-Agent": BROWSER_USER_AGENT } }, signal);
  }
}

async function barcodesForQuery(query: string, signal: AbortSignal) {
  const codes: string[] = [];
  for (const base of OFF_SEARCH_URLS) {
    if (signal.aborted) break;
    try {
      const url = `${base}?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=8`;
      const payload = await fetchOffSearch(url, signal);
      const record = asRecord(payload);
      const products = record ? asArray(record.products) : [];
      for (const item of products) {
        const product = asRecord(item);
        const name = readString(product, "product_name");
        const code = readString(product, "code") || readString(product, "_id");
        if (!code || codes.includes(code)) continue;
        if (name && !nameMatches(name, query)) continue;
        codes.push(code);
      }
      if (codes.length > 0) break;
    } catch (error) {
      const message = error instanceof Error ? error.message : "unknown";
      console.warn("open-prices-off-search", message.slice(0, 200));
    }
  }
  return codes.slice(0, 6);
}

export async function searchOpenPrices(query: string, signal: AbortSignal): Promise<NormalizedProduct[]> {
  const codes = await barcodesForQuery(query, signal);
  if (codes.length === 0 || signal.aborted) return [];

  const url =
    `${OPEN_PRICES}?product_code__in=${codes.map(encodeURIComponent).join(",")}` +
    `&location__osm_address_country_code=ES&currency=EUR&size=20&order_by=-date`;
  const payload = await fetchJson(
    url,
    { method: "GET", headers: { "User-Agent": BROWSER_USER_AGENT } },
    signal,
  );
  const record = asRecord(payload);
  const items = record ? asArray(record.items) : [];
  return items.flatMap((item) => {
    const product = mapPrice(item);
    return product ? [product] : [];
  });
}
