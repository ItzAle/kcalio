import { NutritionError, scaleIngredients } from "@/lib/nutrition";
import { asHttpUrl, parseIngredients } from "@/lib/parse";
import {
  MEAL_TYPES,
  type MealType,
  type MenuOption,
  type MenuResponse,
  type Producto,
  type Receta,
} from "@/lib/types";

function optionFromRecipe(recipe: Receta, target: number): MenuOption | null {
  try {
    const scaled = scaleIngredients(recipe.ingredientes, target);
    return {
      id: `recipe:${recipe.id}`,
      source: "receta",
      nombre: recipe.nombre,
      tipo_comida: recipe.tipo_comida,
      tiempo_min: recipe.tiempo_min,
      ingredientes: scaled.ingredientes,
      totales: scaled.totales,
    };
  } catch (error) {
    if (error instanceof NutritionError) return null;
    throw error;
  }
}

function optionFromProduct(
  product: Producto,
  meal: MealType,
  target: number,
): MenuOption | null {
  if (product.kcal_100g <= 0) return null;
  try {
    const scaled = scaleIngredients(
      [
        {
          producto_id: product.id,
          nombre: product.nombre,
          gramos_base: 100,
          kcal_100g: product.kcal_100g,
          proteinas_100g: product.proteinas_100g,
          hidratos_100g: product.hidratos_100g,
          grasas_100g: product.grasas_100g,
        },
      ],
      target,
    );
    return {
      id: `product:${product.id}`,
      source: "producto",
      nombre: product.nombre,
      tipo_comida: meal,
      tiempo_min: null,
      ingredientes: scaled.ingredientes,
      totales: scaled.totales,
    };
  } catch (error) {
    if (error instanceof NutritionError) return null;
    throw error;
  }
}

export function optionsForMeal(
  meal: MealType,
  target: number,
  recipes: Receta[],
  products: Producto[],
) {
  const options: MenuOption[] = [];
  for (const recipe of recipes) {
    if (options.length >= 3) break;
    if (recipe.tipo_comida !== meal) continue;
    const option = optionFromRecipe(recipe, target);
    if (option) options.push(option);
  }
  for (const product of products) {
    if (options.length >= 3) break;
    if (options.some((option) => option.id === `product:${product.id}`)) continue;
    const option = optionFromProduct(product, meal, target);
    if (option) options.push(option);
  }
  return options;
}

export function buildMenu(
  distribution: Record<MealType, number>,
  recipes: Receta[],
  products: Producto[],
): MenuResponse {
  const comidas = {} as MenuResponse["comidas"];
  for (const meal of MEAL_TYPES) {
    comidas[meal] = optionsForMeal(meal, distribution[meal], recipes, products);
  }
  const total = MEAL_TYPES.reduce((sum, meal) => sum + distribution[meal], 0);
  return { distribucion: distribution, total, comidas };
}

export function recipesFromRows(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as Record<string, unknown>;
    const ingredientes = parseIngredients(record.ingredientes);
    const id = typeof record.id === "string" ? record.id : "";
    const nombre = typeof record.nombre === "string" ? record.nombre.trim() : "";
    const tipo = typeof record.tipo_comida === "string" ? record.tipo_comida : "";
    if (!id || !nombre || !MEAL_TYPES.some((meal) => meal === tipo)) return [];
    return [
      {
        id,
        user_id: typeof record.user_id === "string" ? record.user_id : "",
        nombre,
        tipo_comida: tipo as MealType,
        tiempo_min: Number(record.tiempo_min) || 0,
        ingredientes,
        preparacion: [],
        imagen_url: asHttpUrl(record.imagen_url),
        created_at: typeof record.created_at === "string" ? record.created_at : "",
      } satisfies Receta,
    ];
  });
}
