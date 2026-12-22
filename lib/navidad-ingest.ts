import { normalizeName } from "@/lib/ingest";
import { asCategory, asDishType, asNumber, asRecord, asString, asUnit } from "@/lib/parse";
import { roundQuantity } from "@/lib/navidad";
import type { Category, DishType, Unit } from "@/lib/types";

export type NavidadIngestIngredient = {
  nombre: string;
  cantidad: number;
  unidad: Unit;
  categoria: Category;
};

export type NavidadIngestResult = {
  nombre: string;
  tipo: DishType;
  raciones: number;
  notas: string;
  ingredientes: NavidadIngestIngredient[];
};

function parseIngredient(value: unknown): NavidadIngestIngredient | null {
  const record = asRecord(value);
  if (!record) return null;
  const nombre = asString(record.nombre);
  const cantidad = roundQuantity(asNumber(record.cantidad));
  if (!nombre || cantidad <= 0) return null;
  return {
    nombre,
    cantidad,
    unidad: asUnit(record.unidad),
    categoria: asCategory(record.categoria),
  };
}

function parseNotes(record: Record<string, unknown>) {
  const notes = asString(record.notas);
  if (notes) return notes;
  if (!Array.isArray(record.preparacion)) return "";
  return record.preparacion.map((step) => asString(step)).filter(Boolean).join("\n");
}

function parseDish(value: unknown): NavidadIngestResult | null {
  const record = asRecord(value);
  if (!record) return null;
  const nombre = asString(record.nombre);
  const rawIngredients = Array.isArray(record.ingredientes) ? record.ingredientes : [];
  const ingredientes = rawIngredients.flatMap((item) => {
    const ingredient = parseIngredient(item);
    return ingredient ? [ingredient] : [];
  });
  if (!nombre || ingredientes.length === 0) return null;
  const raciones = Math.round(asNumber(record.raciones, 8));
  return {
    nombre,
    tipo: asDishType(record.tipo),
    raciones: raciones >= 1 ? raciones : 8,
    notas: parseNotes(record),
    ingredientes,
  };
}

export function parseNavidadIngest(value: unknown): NavidadIngestResult[] {
  const record = asRecord(value);
  const raw = Array.isArray(value) ? value : Array.isArray(record?.platos) ? record.platos : record ? [record] : [];
  const seen = new Set<string>();
  return raw.flatMap((item) => {
    const dish = parseDish(item);
    if (!dish) return [];
    const key = normalizeName(dish.nombre);
    if (!key || seen.has(key)) return [];
    seen.add(key);
    return [dish];
  });
}

export function hasNavidadDishes(result: NavidadIngestResult[] | null): result is NavidadIngestResult[] {
  return Array.isArray(result) && result.length > 0;
}
