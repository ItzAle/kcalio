import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeName } from "@/lib/ingest";
import { asRecord, asString } from "@/lib/parse";
import type { Category, Ingredient, Unit } from "@/lib/types";

export type StockItem = {
  nombre: string;
  categoria: Category;
  kcal_100g: number;
  proteinas_100g: number;
  hidratos_100g: number;
  grasas_100g: number;
  cantidad: number;
  unidad: Unit;
};

export function stockFromIngredients(ingredients: Ingredient[]): StockItem[] {
  return ingredients
    .filter((ingredient) => ingredient.nombre.trim())
    .map((ingredient) => ({
      nombre: ingredient.nombre.trim(),
      categoria: "otros",
      kcal_100g: ingredient.kcal_100g,
      proteinas_100g: ingredient.proteinas_100g,
      hidratos_100g: ingredient.hidratos_100g,
      grasas_100g: ingredient.grasas_100g,
      cantidad: ingredient.gramos_base > 0 ? ingredient.gramos_base : 1,
      unidad: "g",
    }));
}

export async function rememberIngredients(
  supabase: SupabaseClient,
  userId: string,
  items: StockItem[],
): Promise<{ error: string | null; ids: Map<string, string> }> {
  const ids = new Map<string, string>();
  const unique = new Map<string, StockItem>();
  for (const item of items) {
    const key = normalizeName(item.nombre);
    if (!key) continue;
    unique.set(key, { ...item, nombre: item.nombre.trim() });
  }

  const { data: catalogRows, error: catalogReadError } = await supabase.from("productos").select("id, nombre");
  if (catalogReadError) return { error: catalogReadError.message, ids };
  for (const row of catalogRows ?? []) {
    const record = asRecord(row);
    const nombre = normalizeName(asString(record?.nombre));
    const id = asString(record?.id);
    if (nombre && id) ids.set(nombre, id);
  }

  const fresh = [...unique.values()].filter((item) => !ids.has(normalizeName(item.nombre)));
  if (fresh.length === 0) return { error: null, ids };

  const { data, error } = await supabase
    .from("productos")
    .insert(
      fresh.map((item) => ({
        user_id: userId,
        nombre: item.nombre,
        categoria: item.categoria,
        kcal_100g: item.kcal_100g,
        proteinas_100g: item.proteinas_100g,
        hidratos_100g: item.hidratos_100g,
        grasas_100g: item.grasas_100g,
        notas: null,
      })),
    )
    .select("id, nombre");
  if (error) return { error: error.message, ids };
  for (const row of data ?? []) {
    const record = asRecord(row);
    const nombre = normalizeName(asString(record?.nombre));
    const id = asString(record?.id);
    if (nombre && id) ids.set(nombre, id);
  }
  return { error: null, ids };
}

export async function addMissingToShopping(
  supabase: SupabaseClient,
  userId: string,
  items: StockItem[],
): Promise<{ error: string | null; added: number }> {
  const unique = new Map<string, StockItem>();
  for (const item of items) {
    const key = normalizeName(item.nombre);
    if (key) unique.set(key, { ...item, nombre: item.nombre.trim() });
  }
  if (unique.size === 0) return { error: null, added: 0 };

  const remembered = await rememberIngredients(supabase, userId, [...unique.values()]);
  if (remembered.error) return { error: remembered.error, added: 0 };

  const { data: listRows, error: listReadError } = await supabase
    .from("lista_compra")
    .select("nombre_custom, productos(nombre)");
  if (listReadError) return { error: listReadError.message, added: 0 };

  const listed = new Set<string>();
  for (const row of listRows ?? []) {
    const record = asRecord(row);
    const custom = normalizeName(asString(record?.nombre_custom));
    const joined = normalizeName(asString(asRecord(record?.productos)?.nombre));
    if (custom) listed.add(custom);
    if (joined) listed.add(joined);
  }

  const fresh = [...unique.values()].filter((item) => !listed.has(normalizeName(item.nombre)));
  if (fresh.length === 0) return { error: null, added: 0 };

  const { error } = await supabase.from("lista_compra").insert(
    fresh.map((item) => {
      const productoId = remembered.ids.get(normalizeName(item.nombre)) ?? null;
      return {
        user_id: userId,
        producto_id: productoId,
        nombre_custom: productoId ? null : item.nombre,
        categoria: item.categoria,
        cantidad: item.cantidad > 0 ? item.cantidad : 1,
        unidad: item.unidad,
        comprado: false,
        notas: null,
      };
    }),
  );
  if (error) return { error: error.message, added: 0 };
  return { error: null, added: fresh.length };
}
