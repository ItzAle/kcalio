import type { Ingredient, Macros, ScaledIngredient } from "@/lib/types";

export class NutritionError extends Error {
  readonly code: "INVALID_TARGET" | "ZERO_BASE" | "EMPTY";

  constructor(code: "INVALID_TARGET" | "ZERO_BASE" | "EMPTY") {
    super(code);
    this.code = code;
    this.name = "NutritionError";
  }
}

function roundTo(value: number, decimals: number) {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function macrosForGrams(
  grams: number,
  per100: Pick<
    Ingredient,
    "kcal_100g" | "proteinas_100g" | "hidratos_100g" | "grasas_100g"
  >,
): Macros {
  return {
    kcal: (grams * per100.kcal_100g) / 100,
    proteinas: (grams * per100.proteinas_100g) / 100,
    hidratos: (grams * per100.hidratos_100g) / 100,
    grasas: (grams * per100.grasas_100g) / 100,
  };
}

export function sumMacros(items: Macros[]): Macros {
  return items.reduce(
    (total, item) => ({
      kcal: total.kcal + item.kcal,
      proteinas: total.proteinas + item.proteinas,
      hidratos: total.hidratos + item.hidratos,
      grasas: total.grasas + item.grasas,
    }),
    { kcal: 0, proteinas: 0, hidratos: 0, grasas: 0 },
  );
}

export function recipeTotals(ingredients: Ingredient[]): Macros {
  return sumMacros(
    ingredients.map((ingredient) =>
      macrosForGrams(ingredient.gramos_base, ingredient),
    ),
  );
}

function present(macros: Macros, targetKcal: number): Macros {
  const roundedKcal = Math.round(macros.kcal);
  return {
    kcal: Math.abs(macros.kcal - targetKcal) < 0.5 ? targetKcal : roundedKcal,
    proteinas: roundTo(macros.proteinas, 1),
    hidratos: roundTo(macros.hidratos, 1),
    grasas: roundTo(macros.grasas, 1),
  };
}

function gramsClosestToTarget(
  exactGrams: number,
  kcal100: number,
  othersKcal: number,
  target: number,
) {
  let best = Math.max(0, roundTo(exactGrams, 2));
  let bestGap = Math.abs(othersKcal + (best * kcal100) / 100 - target);

  for (const decimals of [1, 2]) {
    const step = 10 ** -decimals;
    const lower = Math.max(0, Math.floor(exactGrams / step + 1e-9) * step);
    const upper = Math.max(0, Math.ceil(exactGrams / step - 1e-9) * step);
    for (const candidate of [roundTo(lower, decimals), roundTo(upper, decimals)]) {
      const gap = Math.abs(othersKcal + (candidate * kcal100) / 100 - target);
      if (gap < bestGap - 1e-9) {
        best = candidate;
        bestGap = gap;
      }
    }
  }

  return best;
}

export function scaleIngredients(
  ingredients: Ingredient[],
  targetKcal: number,
): { ingredientes: ScaledIngredient[]; totales: Macros } {
  if (!Number.isFinite(targetKcal) || targetKcal <= 0) {
    throw new NutritionError("INVALID_TARGET");
  }
  if (ingredients.length === 0) {
    throw new NutritionError("EMPTY");
  }

  const base = recipeTotals(ingredients);
  if (base.kcal <= 0) {
    throw new NutritionError("ZERO_BASE");
  }

  const target = Math.round(targetKcal);
  const factor = target / base.kcal;
  const scaled: ScaledIngredient[] = ingredients.map((ingredient) => ({
    ...ingredient,
    gramos: roundTo(ingredient.gramos_base * factor, 1),
  }));

  let anchorIndex = -1;
  for (let index = 0; index < scaled.length; index += 1) {
    const ingredient = scaled[index];
    if (ingredient.kcal_100g <= 0) continue;
    if (anchorIndex < 0 || ingredient.gramos > scaled[anchorIndex].gramos) {
      anchorIndex = index;
    }
  }
  if (anchorIndex < 0) {
    throw new NutritionError("ZERO_BASE");
  }

  const othersKcal = scaled.reduce((sum, ingredient, index) => {
    if (index === anchorIndex) return sum;
    return sum + (ingredient.gramos * ingredient.kcal_100g) / 100;
  }, 0);
  const anchor = scaled[anchorIndex];
  const exactGrams = Math.max(0, ((target - othersKcal) * 100) / anchor.kcal_100g);
  scaled[anchorIndex] = {
    ...anchor,
    gramos: gramsClosestToTarget(exactGrams, anchor.kcal_100g, othersKcal, target),
  };

  const raw = sumMacros(
    scaled.map((ingredient) => macrosForGrams(ingredient.gramos, ingredient)),
  );

  return { ingredientes: scaled, totales: present(raw, target) };
}
