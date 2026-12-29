import { asNumber, asString, asCategory, asMealType, asUnit, asRecord, parseCookMethods } from "@/lib/parse";
import type { CookMethod, Ingredient, Locale, MealType } from "@/lib/types";
import { isLocale } from "@/lib/types";

export type IngestKind = "compra" | "receta" | "ambos";

export type IngestProduct = {
  nombre: string;
  categoria: ReturnType<typeof asCategory>;
  kcal_100g: number;
  proteinas_100g: number;
  hidratos_100g: number;
  grasas_100g: number;
  cantidad: number;
  unidad: ReturnType<typeof asUnit>;
  notas: string;
};

export type IngestRecipe = {
  nombre: string;
  tipo_comida: MealType;
  metodos_coccion: CookMethod[];
  tiempo_min: number;
  ingredientes: Ingredient[];
  preparacion: string[];
};

export type IngestResult = {
  kind: IngestKind;
  products: IngestProduct[];
  recipe: IngestRecipe | null;
};

function parseProduct(value: unknown): IngestProduct | null {
  const record = asRecord(value);
  if (!record) return null;
  const nombre = asString(record.nombre).slice(0, 120);
  if (!nombre) return null;
  const notas = asString(record.notas).slice(0, 400);
  const cantidad = asNumber(record.cantidad, 1);
  return {
    nombre,
    categoria: asCategory(record.categoria),
    kcal_100g: Math.max(0, asNumber(record.kcal_100g)),
    proteinas_100g: Math.max(0, asNumber(record.proteinas_100g)),
    hidratos_100g: Math.max(0, asNumber(record.hidratos_100g)),
    grasas_100g: Math.max(0, asNumber(record.grasas_100g)),
    cantidad: cantidad > 0 ? cantidad : 1,
    unidad: asUnit(record.unidad),
    notas,
  };
}

function parseRecipe(value: unknown): IngestRecipe | null {
  const record = asRecord(value);
  if (!record) return null;
  const nombre = asString(record.nombre).slice(0, 120);
  if (!nombre) return null;
  const rawIngredients = Array.isArray(record.ingredientes) ? record.ingredientes : [];
  const ingredientes = rawIngredients.flatMap((item) => {
    const ingredient = asRecord(item);
    if (!ingredient) return [];
    const ingredientName = asString(ingredient.nombre);
    if (!ingredientName) return [];
    const parsed: Ingredient = {
      producto_id: null,
      nombre: ingredientName.slice(0, 120),
      gramos_base: Math.max(0, asNumber(ingredient.gramos_base)),
      kcal_100g: Math.max(0, asNumber(ingredient.kcal_100g)),
      proteinas_100g: Math.max(0, asNumber(ingredient.proteinas_100g)),
      hidratos_100g: Math.max(0, asNumber(ingredient.hidratos_100g)),
      grasas_100g: Math.max(0, asNumber(ingredient.grasas_100g)),
    };
    return parsed.gramos_base > 0 ? [parsed] : [];
  });
  const preparacion = Array.isArray(record.preparacion)
    ? record.preparacion
        .map((step) => asString(step).slice(0, 400))
        .filter(Boolean)
        .slice(0, 40)
    : [];
  if (ingredientes.length === 0) return null;
  return {
    nombre,
    tipo_comida: asMealType(record.tipo_comida),
    metodos_coccion: parseCookMethods(record.metodos_coccion),
    tiempo_min: Math.max(0, Math.round(asNumber(record.tiempo_min))),
    ingredientes,
    preparacion,
  };
}

export function parseIngestResult(value: unknown): IngestResult {
  const record = asRecord(value);
  const products = Array.isArray(record?.products)
    ? record.products.flatMap((item) => {
        const product = parseProduct(item);
        return product ? [product] : [];
      })
    : [];
  const recipe = parseRecipe(record?.recipe);
  let kind: IngestKind = "compra";
  if (products.length > 0 && recipe) kind = "ambos";
  else if (recipe) kind = "receta";
  else kind = "compra";
  return { kind, products, recipe };
}

export function normalizeName(value: string) {
  return value.trim().toLowerCase();
}

export function pantryItems(result: IngestResult): IngestProduct[] {
  const byName = new Map<string, IngestProduct>();
  for (const ingredient of result.recipe?.ingredientes ?? []) {
    const key = normalizeName(ingredient.nombre);
    if (!key) continue;
    byName.set(key, {
      nombre: ingredient.nombre.trim(),
      categoria: "otros",
      kcal_100g: ingredient.kcal_100g,
      proteinas_100g: ingredient.proteinas_100g,
      hidratos_100g: ingredient.hidratos_100g,
      grasas_100g: ingredient.grasas_100g,
      cantidad: ingredient.gramos_base > 0 ? ingredient.gramos_base : 1,
      unidad: "g",
      notas: "",
    });
  }
  for (const product of result.products) {
    const key = normalizeName(product.nombre);
    if (!key) continue;
    const previous = byName.get(key);
    byName.set(key, {
      ...product,
      nombre: product.nombre.trim(),
      cantidad: product.cantidad > 0 ? product.cantidad : previous?.cantidad ?? 1,
    });
  }
  return [...byName.values()];
}

export function parseLocale(value: unknown): Locale | null {
  const text = asString(value);
  return isLocale(text) ? text : null;
}
