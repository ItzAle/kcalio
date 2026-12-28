import { NutritionError, scaleIngredients } from "@/lib/nutrition";
import { asHttpUrl, parseCookMethods, parseIngredients } from "@/lib/parse";
import {
  MEAL_TYPES,
  mealsFromDistribution,
  type MealType,
  type MenuOption,
  type MenuResponse,
  type Receta,
} from "@/lib/types";

export function optionFromRecipe(recipe: Receta, target: number): MenuOption | null {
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

export function optionsForMeal(meal: MealType, target: number, recipes: Receta[]) {
  const options: MenuOption[] = [];
  for (const recipe of recipes) {
    if (options.length >= 3) break;
    if (recipe.tipo_comida !== meal) continue;
    const option = optionFromRecipe(recipe, target);
    if (option) options.push(option);
  }
  return options;
}

export function buildMenu(
  distribution: Partial<Record<MealType, number>>,
  recipes: Receta[],
): MenuResponse {
  const tomas = mealsFromDistribution(distribution);
  const comidas: MenuResponse["comidas"] = {};
  let total = 0;
  for (const meal of tomas) {
    const target = distribution[meal] ?? 0;
    total += target;
    comidas[meal] = optionsForMeal(meal, target, recipes);
  }
  return { distribucion: distribution, total, tomas, comidas };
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
    const steps = Array.isArray(record.preparacion)
      ? record.preparacion.filter((step): step is string => typeof step === "string")
      : [];
    return [
      {
        id,
        user_id: typeof record.user_id === "string" ? record.user_id : "",
        nombre,
        tipo_comida: tipo as MealType,
        metodos_coccion: parseCookMethods(record.metodos_coccion),
        tiempo_min: Number(record.tiempo_min) || 0,
        ingredientes,
        preparacion: steps,
        imagen_url: asHttpUrl(record.imagen_url),
        enlace: asHttpUrl(record.enlace),
        created_at: typeof record.created_at === "string" ? record.created_at : "",
      } satisfies Receta,
    ];
  });
}
