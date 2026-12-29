import type { SupabaseClient } from "@supabase/supabase-js";
import { asRecord, asString } from "@/lib/parse";
import { normalizeSearchQuery } from "@/lib/supermarkets/normalize";

export const SEED_SEARCH_ALIASES: Record<string, readonly string[]> = {
  wrap: ["tortilla de trigo", "tortilla de maiz"],
  wraps: ["tortilla de trigo", "tortilla de maiz"],
  fajita: ["tortilla de trigo"],
  fajitas: ["tortilla de trigo"],
  eggplant: ["berenjena"],
  zucchini: ["calabacin"],
  courgette: ["calabacin"],
  "bell pepper": ["pimiento"],
  "chicken breast": ["pechuga de pollo"],
  "olive oil": ["aceite de oliva"],
  cilantro: ["cilantro"],
  coriander: ["cilantro"],
  scallion: ["cebolleta"],
  "green onion": ["cebolleta"],
  shrimp: ["gamba", "langostino"],
  prawn: ["gamba"],
  prawns: ["gambas"],
  cornstarch: ["maicena"],
  "corn starch": ["maicena"],
  "baking soda": ["bicarbonato"],
  "heavy cream": ["nata para montar"],
  "ground beef": ["carne picada"],
  mince: ["carne picada"],
  "soy sauce": ["salsa de soja"],
  oatmeal: ["copos de avena"],
  oats: ["copos de avena"],
  cookie: ["galleta"],
  cookies: ["galletas"],
  chips: ["patatas fritas"],
};

function uniqueTerms(values: string[], exclude: string) {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const value of values) {
    const normalized = normalizeSearchQuery(value);
    if (!normalized || normalized === exclude || seen.has(normalized)) continue;
    seen.add(normalized);
    terms.push(normalized);
  }
  return terms;
}

export function seedAliasesFor(query: string) {
  const direct = SEED_SEARCH_ALIASES[query] ?? [];
  const nested: string[] = [...direct];
  for (const [key, aliases] of Object.entries(SEED_SEARCH_ALIASES)) {
    if (key === query) continue;
    if (
      query.split(" ").includes(key) ||
      query.includes(` ${key} `) ||
      query.startsWith(`${key} `) ||
      query.endsWith(` ${key}`)
    ) {
      nested.push(...aliases);
    }
  }
  return uniqueTerms(nested, query);
}

export async function loadStoredAliases(supabase: SupabaseClient, query: string) {
  const { data, error } = await supabase.from("alias_busqueda_super").select("alias").eq("consulta", query);
  if (error || !data) return [];
  return uniqueTerms(
    data.flatMap((row) => {
      const alias = asString(asRecord(row)?.alias);
      return alias ? [alias] : [];
    }),
    query,
  );
}

export async function saveSearchAliases(
  supabase: SupabaseClient,
  query: string,
  aliases: string[],
  origen: "semilla" | "gemini",
) {
  const rows = uniqueTerms(aliases, query).map((alias) => ({
    consulta: query,
    alias,
    origen,
  }));
  if (rows.length === 0) return;
  const { error } = await supabase.rpc("guardar_alias_busqueda_super", {
    p_consulta: query,
    p_aliases: rows.map((row) => row.alias),
    p_origen: origen,
  });
  if (error) {
    console.warn("supermarket-alias-save", error.message.slice(0, 200));
  }
}

export function mergeAliases(query: string, stored: string[]) {
  return uniqueTerms([...seedAliasesFor(query), ...stored], query).slice(0, 3);
}
