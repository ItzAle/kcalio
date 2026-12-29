import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeName } from "@/lib/ingest";
import { asHttpUrl, parseNavidadCompra, parseNavidadPlatos } from "@/lib/parse";
import type { Category, NavidadCompraItem, NavidadPlato, Unit } from "@/lib/types";

export type AggregatedNavidadItem = {
  nombre: string;
  cantidad: number;
  unidad: Unit;
  categoria: Category;
  platos: string[];
};

export function roundQuantity(value: number) {
  return Math.round(value * 100) / 100;
}

export function shoppingKey(nombre: string, unidad: Unit) {
  return `${normalizeName(nombre)}::${unidad}`;
}

export function parseDishUrl(value: string): { url: string | null; invalid: boolean } {
  const text = value.trim();
  if (!text) return { url: null, invalid: false };
  const url = asHttpUrl(text);
  return url ? { url, invalid: false } : { url: null, invalid: true };
}

export function aggregateNavidadShopping(dishes: NavidadPlato[]): AggregatedNavidadItem[] {
  const grouped = new Map<string, AggregatedNavidadItem>();

  for (const dish of dishes) {
    for (const ingredient of dish.ingredientes) {
      const nombre = ingredient.nombre.trim();
      const key = shoppingKey(nombre, ingredient.unidad);
      if (!normalizeName(nombre) || ingredient.cantidad <= 0) continue;

      const current = grouped.get(key);
      if (!current) {
        grouped.set(key, {
          nombre,
          cantidad: roundQuantity(ingredient.cantidad),
          unidad: ingredient.unidad,
          categoria: ingredient.categoria,
          platos: [dish.nombre],
        });
        continue;
      }

      current.cantidad = roundQuantity(current.cantidad + ingredient.cantidad);
      if (current.categoria === "otros" && ingredient.categoria !== "otros") {
        current.categoria = ingredient.categoria;
      }
      if (!current.platos.includes(dish.nombre)) current.platos.push(dish.nombre);
    }
  }

  return [...grouped.values()].sort((left, right) => {
    const category = left.categoria.localeCompare(right.categoria);
    if (category !== 0) return category;
    return left.nombre.localeCompare(right.nombre, undefined, { sensitivity: "base" });
  });
}

export function purposeForItem(item: NavidadCompraItem) {
  return item.notas?.trim() ?? "";
}

export async function syncNavidadCompra(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ error: string | null }> {
  const [dishResult, shopResult] = await Promise.all([
    supabase.from("navidad_platos").select("*, navidad_ingredientes(*)").order("created_at"),
    supabase.from("navidad_compra").select("*").eq("origen", "plato"),
  ]);
  if (dishResult.error) return { error: dishResult.error.message };
  if (shopResult.error) return { error: shopResult.error.message };

  const aggregated = aggregateNavidadShopping(parseNavidadPlatos(dishResult.data));
  const existing = parseNavidadCompra(shopResult.data);
  const existingByKey = new Map(existing.map((item) => [shoppingKey(item.nombre, item.unidad), item]));
  const nextKeys = new Set(aggregated.map((item) => shoppingKey(item.nombre, item.unidad)));

  const staleIds = existing.filter((item) => !nextKeys.has(shoppingKey(item.nombre, item.unidad))).map((item) => item.id);
  if (staleIds.length > 0) {
    const { error } = await supabase.from("navidad_compra").delete().in("id", staleIds);
    if (error) return { error: error.message };
  }

  for (const item of aggregated) {
    const key = shoppingKey(item.nombre, item.unidad);
    const previous = existingByKey.get(key);
    const payload = {
      nombre: item.nombre,
      cantidad: item.cantidad,
      unidad: item.unidad,
      categoria: item.categoria,
      origen: "plato" as const,
      notas: item.platos.join(", "),
    };

    if (previous) {
      const { error } = await supabase.from("navidad_compra").update(payload).eq("id", previous.id).eq("user_id", userId);
      if (error) return { error: error.message };
      continue;
    }

    const { error } = await supabase.from("navidad_compra").insert({
      user_id: userId,
      ...payload,
      comprado: false,
    });
    if (error) return { error: error.message };
  }

  return { error: null };
}
