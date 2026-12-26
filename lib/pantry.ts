import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeName } from "@/lib/ingest";
import { asRecord, asString, asUnit } from "@/lib/parse";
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

export type ListedStock = {
  id: string;
  nombre: string;
  cantidad: number;
  unidad: Unit;
  comprado: boolean;
};

function listedName(row: unknown) {
  const record = asRecord(row);
  const custom = asString(record?.nombre_custom);
  const joined = asString(asRecord(record?.productos)?.nombre);
  return joined || custom;
}

export async function loadListedStock(
  supabase: SupabaseClient,
): Promise<{ error: string | null; items: ListedStock[] }> {
  const { data, error } = await supabase
    .from("lista_compra")
    .select("id, cantidad, unidad, comprado, nombre_custom, productos(nombre)");
  if (error) return { error: error.message, items: [] };
  const items: ListedStock[] = [];
  for (const row of data ?? []) {
    const record = asRecord(row);
    const id = asString(record?.id);
    const nombre = listedName(row);
    if (!id || !nombre) continue;
    const cantidad = typeof record?.cantidad === "number" ? record.cantidad : Number(record?.cantidad);
    items.push({
      id,
      nombre,
      cantidad: Number.isFinite(cantidad) ? cantidad : 0,
      unidad: asUnit(record?.unidad),
      comprado: record?.comprado === true,
    });
  }
  return { error: null, items };
}

export function listedMatch(items: ListedStock[], nombre: string) {
  const key = normalizeName(nombre);
  return items.find((item) => normalizeName(item.nombre) === key) ?? null;
}

function extraAmount(listed: ListedStock, item: StockItem) {
  if (listed.unidad === item.unidad) return item.cantidad > 0 ? item.cantidad : 1;
  return 1;
}

export async function addSelectedToShopping(
  supabase: SupabaseClient,
  userId: string,
  items: StockItem[],
): Promise<{ error: string | null; added: number; increased: number }> {
  const unique = new Map<string, StockItem>();
  for (const item of items) {
    const key = normalizeName(item.nombre);
    if (key) unique.set(key, { ...item, nombre: item.nombre.trim() });
  }
  if (unique.size === 0) return { error: null, added: 0, increased: 0 };

  const remembered = await rememberIngredients(supabase, userId, [...unique.values()]);
  if (remembered.error) return { error: remembered.error, added: 0, increased: 0 };

  const listed = await loadListedStock(supabase);
  if (listed.error) return { error: listed.error, added: 0, increased: 0 };

  const fresh: StockItem[] = [];
  const bumps: { id: string; cantidad: number }[] = [];
  for (const item of unique.values()) {
    const match = listedMatch(listed.items, item.nombre);
    if (!match) {
      fresh.push(item);
      continue;
    }
    bumps.push({ id: match.id, cantidad: match.cantidad + extraAmount(match, item) });
  }

  if (fresh.length > 0) {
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
    if (error) return { error: error.message, added: 0, increased: 0 };
  }

  for (const bump of bumps) {
    const { error } = await supabase
      .from("lista_compra")
      .update({ cantidad: bump.cantidad, comprado: false })
      .eq("id", bump.id);
    if (error) return { error: error.message, added: fresh.length, increased: 0 };
  }

  return { error: null, added: fresh.length, increased: bumps.length };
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
