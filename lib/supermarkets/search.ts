import type { SupabaseClient } from "@supabase/supabase-js";
import { asRecord, asString } from "@/lib/parse";
import { loadStoredAliases, mergeAliases, saveSearchAliases } from "@/lib/supermarkets/aliases";
import { suggestSupermarketAliases } from "@/lib/supermarkets/gemini-alias";
import { ADAPTER_TIMEOUT_MS, ADAPTER_TIMEOUTS } from "@/lib/supermarkets/http";
import { searchMercadona } from "@/lib/supermarkets/mercadona";
import { isMercadonaName, normalizeSearchQuery } from "@/lib/supermarkets/normalize";
import { searchOpenPrices } from "@/lib/supermarkets/openPrices";
import { searchSuperfudis } from "@/lib/supermarkets/superfudis";
import { searchTracce, TRACCE_FALLBACK_STORES } from "@/lib/supermarkets/tracce";
import { isProductSource, type NormalizedProduct } from "@/lib/supermarkets/types";
import { createClient } from "@/lib/supabase/server";

export const CACHE_TTL_DAYS = 14;
const CACHE_VERSION = "v4";

function cacheConsulta(query: string) {
  return `${query}|${CACHE_VERSION}`;
}

type AdapterSearch = (query: string, signal: AbortSignal) => Promise<NormalizedProduct[]>;

export type SupermarketSearchResult = {
  query: string;
  products: NormalizedProduct[];
  cached: boolean;
  searchedTerms: string[];
};

const PRIMARY_ADAPTERS: { name: string; search: AdapterSearch }[] = [
  { name: "mercadona", search: searchMercadona },
  { name: "superfudis", search: searchSuperfudis },
  { name: "open_prices", search: searchOpenPrices },
];

function cacheCutoffIso() {
  return new Date(Date.now() - CACHE_TTL_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

function comparePrice(product: NormalizedProduct) {
  return product.pricePerUnit ?? product.price;
}

function sortProducts(products: NormalizedProduct[]) {
  return [...products].sort((left, right) => {
    const delta = comparePrice(left) - comparePrice(right);
    if (delta !== 0) return delta;
    return left.price - right.price;
  });
}

function sourceRank(source: NormalizedProduct["source"]) {
  if (source === "mercadona_direct") return 0;
  if (source === "tracce") return 1;
  if (source === "superfudis") return 2;
  return 3;
}

function dedupeProducts(products: NormalizedProduct[]) {
  const hasDirectMercadona = products.some((product) => product.source === "mercadona_direct");
  const best = new Map<string, NormalizedProduct>();

  for (const product of products) {
    if (
      hasDirectMercadona &&
      isMercadonaName(product.supermarket) &&
      product.source !== "mercadona_direct"
    ) {
      continue;
    }
    const key = `${product.supermarket}|${product.productName.toLowerCase()}`;
    const current = best.get(key);
    if (!current || sourceRank(product.source) < sourceRank(current.source)) {
      best.set(key, product);
    }
  }

  return [...best.values()];
}

function parseCachedProduct(value: unknown): NormalizedProduct | null {
  const record = asRecord(value);
  if (!record) return null;
  const supermarket = asString(record.supermercado);
  const productName = asString(record.nombre_producto);
  const source = asString(record.fuente);
  const price = Number(record.precio);
  if (!supermarket || !productName || !isProductSource(source) || !Number.isFinite(price) || price < 0) {
    return null;
  }
  const unitPriceRaw = record.precio_unidad;
  const unitPrice =
    unitPriceRaw === null || unitPriceRaw === undefined || unitPriceRaw === ""
      ? null
      : Number(unitPriceRaw);
  const unit = asString(record.unidad);
  const imageUrl = asString(record.imagen_url);
  const productUrl = asString(record.producto_url);
  return {
    supermarket,
    productName,
    price,
    pricePerUnit: unitPrice !== null && Number.isFinite(unitPrice) ? unitPrice : null,
    unit: unit || null,
    imageUrl: imageUrl || null,
    productUrl: productUrl || null,
    source,
  };
}

async function readCache(supabase: SupabaseClient, query: string): Promise<NormalizedProduct[] | null> {
  const { data, error } = await supabase
    .from("cache_productos_super")
    .select(
      "supermercado, nombre_producto, precio, precio_unidad, unidad, imagen_url, producto_url, fuente, updated_at",
    )
    .eq("consulta", query)
    .gte("updated_at", cacheCutoffIso());
  if (error || !data || data.length === 0) return null;
  const products = data.flatMap((row) => {
    const parsed = parseCachedProduct(row);
    return parsed ? [parsed] : [];
  });
  return products.length > 0 ? sortProducts(products) : null;
}

async function writeCache(supabase: SupabaseClient, query: string, products: NormalizedProduct[]) {
  const { error: deleteError } = await supabase.from("cache_productos_super").delete().eq("consulta", query);
  if (deleteError) {
    console.warn("supermarket-cache-delete", deleteError.message.slice(0, 200));
  }
  if (products.length === 0) return;
  const now = new Date().toISOString();
  const { error: insertError } = await supabase.from("cache_productos_super").insert(
    products.map((product) => ({
      consulta: query,
      supermercado: product.supermarket,
      nombre_producto: product.productName,
      precio: product.price,
      precio_unidad: product.pricePerUnit,
      unidad: product.unit,
      imagen_url: product.imageUrl,
      producto_url: product.productUrl,
      fuente: product.source,
      updated_at: now,
    })),
  );
  if (insertError) {
    console.warn("supermarket-cache-insert", insertError.message.slice(0, 200));
  }
}

async function runAdapter(name: string, search: AdapterSearch, query: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ADAPTER_TIMEOUTS[name] ?? ADAPTER_TIMEOUT_MS);
  try {
    return await search(query, controller.signal);
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown";
    console.warn(`supermarket-adapter ${name}`, message.slice(0, 200));
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function missingTracceStores(products: NormalizedProduct[]) {
  const present = new Set(products.map((product) => product.supermarket));
  return TRACCE_FALLBACK_STORES.filter((store) => !present.has(store));
}

function shouldCache(products: NormalizedProduct[]) {
  return products.some((product) => !isMercadonaName(product.supermarket));
}

async function collectAdapters(
  adapters: { name: string; search: AdapterSearch }[],
  term: string,
) {
  const settled = await Promise.allSettled(
    adapters.map((adapter) => runAdapter(adapter.name, adapter.search, term)),
  );
  const collected: NormalizedProduct[] = [];
  for (const result of settled) {
    if (result.status === "fulfilled") collected.push(...result.value);
    else console.warn("supermarket-adapter", String(result.reason).slice(0, 200));
  }
  return collected;
}

async function searchTerm(term: string) {
  const collected = await collectAdapters(PRIMARY_ADAPTERS, term);
  const missingStores = missingTracceStores(collected);
  if (missingStores.length > 0) {
    const tracceProducts = await runAdapter(
      "tracce",
      (query, signal) => searchTracce(query, signal, missingStores),
      term,
    );
    collected.push(...tracceProducts);
  }
  return limitPerSupermarket(sortProducts(dedupeProducts(collected)));
}

const MAX_PRODUCTS_PER_SUPERMARKET = 12;

function limitPerSupermarket(products: NormalizedProduct[]) {
  const counts = new Map<string, number>();
  const limited: NormalizedProduct[] = [];
  for (const product of products) {
    const count = counts.get(product.supermarket) ?? 0;
    if (count >= MAX_PRODUCTS_PER_SUPERMARKET) continue;
    counts.set(product.supermarket, count + 1);
    limited.push(product);
  }
  return limited;
}

async function searchFirstHit(terms: string[]) {
  const searchedTerms: string[] = [];
  for (const term of terms) {
    searchedTerms.push(term);
    const products = await searchTerm(term);
    if (products.length > 0) return { products, searchedTerms };
  }
  return { products: [] as NormalizedProduct[], searchedTerms };
}

const inflightSearches = new Map<string, Promise<SupermarketSearchResult>>();

export function searchSupermarketProducts(
  query: string,
  options?: { refresh?: boolean },
): Promise<SupermarketSearchResult> {
  const normalized = normalizeSearchQuery(query);
  if (!normalized) return Promise.resolve({ query: "", products: [], cached: false, searchedTerms: [] });
  const key = `${normalized}|${options?.refresh ? "refresh" : "cache"}`;
  const current = inflightSearches.get(key);
  if (current) return current;
  const search = runSupermarketSearch(normalized, options).finally(() => {
    if (inflightSearches.get(key) === search) inflightSearches.delete(key);
  });
  inflightSearches.set(key, search);
  return search;
}

async function runSupermarketSearch(
  normalized: string,
  options?: { refresh?: boolean },
): Promise<SupermarketSearchResult> {
  let supabase: SupabaseClient | null = null;
  try {
    supabase = await createClient();
  } catch {
    supabase = null;
  }

  if (supabase && !options?.refresh) {
    const cached = await readCache(supabase, cacheConsulta(normalized));
    if (cached) {
      return { query: normalized, products: cached, cached: true, searchedTerms: [normalized] };
    }
  }

  const stored = supabase ? await loadStoredAliases(supabase, normalized) : [];
  const aliases = mergeAliases(normalized, stored);
  const firstPass = await searchFirstHit([normalized, ...aliases]);
  if (firstPass.products.length > 0) {
    if (supabase && shouldCache(firstPass.products)) {
      await writeCache(supabase, cacheConsulta(normalized), firstPass.products);
    }
    return {
      query: normalized,
      products: firstPass.products,
      cached: false,
      searchedTerms: firstPass.searchedTerms,
    };
  }

  const geminiTerms = (await suggestSupermarketAliases(normalized)).filter(
    (term) => term !== normalized && !aliases.includes(term),
  );
  const secondPass = await searchFirstHit(geminiTerms);
  if (supabase && secondPass.products.length > 0) {
    await saveSearchAliases(supabase, normalized, geminiTerms, "gemini");
    if (shouldCache(secondPass.products)) {
      await writeCache(supabase, cacheConsulta(normalized), secondPass.products);
    }
  }

  return {
    query: normalized,
    products: secondPass.products,
    cached: false,
    searchedTerms: [...firstPass.searchedTerms, ...secondPass.searchedTerms],
  };
}
