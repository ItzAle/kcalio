import { asRecord } from "@/lib/parse";
import { supermarketKey } from "@/lib/supermarkets/normalize";
import { asArray, fetchJson, httpUrl, readNumber, readRecord, readString } from "@/lib/supermarkets/http";
import type { NormalizedProduct } from "@/lib/supermarkets/types";

const COMPARE_URL = "https://supercomparador-i9tw.onrender.com/api/v1/compare-basket";
const CATALOG_SEARCH_URL = "https://supercomparador-i9tw.onrender.com/site/catalog/search";
const RETAILERS = [
  "Mercadona",
  "Carrefour",
  "Dia",
  "Consum",
  "Eroski",
  "El Corte Inglés",
  "ahorramas",
  "BM",
  "Alcampo",
];

function unitLabel(value: string): string | null {
  const unit = value.trim().toLowerCase();
  if (!unit) return null;
  if (unit === "l") return "L";
  return unit;
}

function mapOffer(value: unknown): NormalizedProduct | null {
  const offer = asRecord(value);
  if (!offer) return null;
  const supermarket = supermarketKey(readString(offer, "retailer"));
  const productName = readString(offer, "name");
  const price = readNumber(offer, "price_eur");
  if (!supermarket || !productName || price === null || price < 0) return null;
  const pricePerUnit = readNumber(offer, "eur_per_unit");
  return {
    supermarket,
    productName,
    price,
    pricePerUnit: pricePerUnit !== null && pricePerUnit >= 0 ? pricePerUnit : null,
    unit: unitLabel(readString(offer, "comparison_unit") || readString(offer, "unit_size_unit")),
    imageUrl: httpUrl(
      readString(offer, "image_url") || readString(offer, "offer_image_url") || readString(offer, "imageUrl"),
    ),
    productUrl: httpUrl(readString(offer, "source_url")),
    source: "superfudis",
  };
}

function productsFromOffers(offers: unknown[]) {
  return offers.flatMap((offer) => {
    const mapped = mapOffer(offer);
    return mapped ? [mapped] : [];
  });
}

async function searchCatalog(query: string, signal: AbortSignal) {
  const request = () =>
    fetchJson(
      CATALOG_SEARCH_URL,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query }),
      },
      signal,
    );
  let payload: unknown;
  try {
    payload = await request();
  } catch (error) {
    if (signal.aborted) throw error;
    await new Promise((resolve) => setTimeout(resolve, 700));
    payload = await request();
  }
  const record = asRecord(payload);
  return productsFromOffers(record ? asArray(record.offers) : []);
}

export async function searchSuperfudis(query: string, signal: AbortSignal): Promise<NormalizedProduct[]> {
  try {
    const catalog = await searchCatalog(query, signal);
    if (catalog.length > 0) return catalog;
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.warn("superfudis-catalog", message.slice(0, 200));
  }

  const payload = await fetchJson(
    COMPARE_URL,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        items: [{ query, quantity: 1 }],
        retailers: RETAILERS,
        include_delivery: false,
      }),
    },
    signal,
  );

  const record = asRecord(payload);
  const items = record ? asArray(record.items) : [];
  const products: NormalizedProduct[] = [];
  for (const item of items) {
    const row = asRecord(item);
    const offers = row ? asArray(row.offers) : [];
    for (const offer of offers) {
      const mapped = mapOffer(offer);
      if (mapped) products.push(mapped);
    }
    const product = row ? readRecord(row, "product") : null;
    if (offers.length === 0 && product) {
      const mapped = mapOffer({
        retailer: readString(product, "retailer") || "superfudis",
        name: readString(product, "name"),
        price_eur: readNumber(product, "price_eur"),
        eur_per_unit: readNumber(product, "eur_per_unit"),
        comparison_unit: readString(product, "comparison_unit"),
        source_url: readString(product, "source_url"),
      });
      if (mapped) products.push(mapped);
    }
  }
  return products.slice(0, 20);
}
