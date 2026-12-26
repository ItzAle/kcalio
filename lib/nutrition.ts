import {
  DEFAULT_DISTRIBUTIONS,
  MEAL_PRESETS,
  type BodySex,
  type Ingredient,
  type Macros,
  type MealCount,
  type MealType,
  type NutritionGoal,
  type ScaledIngredient,
} from "@/lib/types";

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

export type BodyStats = {
  pesoKg: number;
  alturaCm: number;
  edad: number;
  sexo: BodySex;
  diasEntreno: number;
};

export type DailyTargets = {
  tmb: number;
  tdee: number;
  kcalEntreno: number;
  kcalDescanso: number;
  proteinas: number;
  hidratosEntreno: number;
  grasasEntreno: number;
  hidratosDescanso: number;
  grasasDescanso: number;
};

const PROTEIN_PER_KG: Record<NutritionGoal, number> = {
  perder: 2,
  mantener: 1.6,
  ganar: 2,
  ganar_peso: 1.8,
  comer_mejor: 1.6,
};

export function basalMetabolicRate(stats: BodyStats) {
  const base = 10 * stats.pesoKg + 6.25 * stats.alturaCm - 5 * stats.edad;
  if (stats.sexo === "hombre") return base + 5;
  if (stats.sexo === "mujer") return base - 161;
  return base - 78;
}

export function activityFactor(days: number) {
  if (days <= 2) return 1.375;
  if (days === 3) return 1.46;
  if (days === 4) return 1.55;
  if (days === 5) return 1.64;
  return 1.725;
}

export function calorieFloor(sexo: BodySex) {
  if (sexo === "mujer") return 1400;
  if (sexo === "hombre") return 1600;
  return 1500;
}

function goalAdjustedKcal(tdee: number, goal: NutritionGoal) {
  if (goal === "perder") return tdee - 450;
  if (goal === "ganar") return tdee + 250;
  if (goal === "ganar_peso") return tdee + 450;
  return tdee;
}

function macrosFromKcal(kcal: number, pesoKg: number, goal: NutritionGoal) {
  const proteinas = roundTo(pesoKg * PROTEIN_PER_KG[goal], 1);
  const proteinKcal = proteinas * 4;
  let fatRatio = 0.28;
  if (proteinKcal + kcal * fatRatio > kcal * 0.95) fatRatio = 0.2;
  const grasas = roundTo((kcal * fatRatio) / 9, 1);
  const remaining = Math.max(0, kcal - proteinKcal - grasas * 9);
  return {
    proteinas,
    grasas,
    hidratos: roundTo(remaining / 4, 1),
  };
}

export function dailyTargets(stats: BodyStats, goal: NutritionGoal): DailyTargets {
  const tmb = Math.round(basalMetabolicRate(stats));
  const tdee = Math.round(tmb * activityFactor(stats.diasEntreno));
  const floor = calorieFloor(stats.sexo);
  const kcalEntreno = Math.max(floor, Math.round(goalAdjustedKcal(tdee, goal)));
  const kcalDescanso = Math.max(floor, kcalEntreno - 150);
  const train = macrosFromKcal(kcalEntreno, stats.pesoKg, goal);
  const rest = macrosFromKcal(kcalDescanso, stats.pesoKg, goal);
  return {
    tmb,
    tdee,
    kcalEntreno,
    kcalDescanso,
    proteinas: train.proteinas,
    hidratosEntreno: train.hidratos,
    grasasEntreno: train.grasas,
    hidratosDescanso: rest.hidratos,
    grasasDescanso: rest.grasas,
  };
}

export function distributeMeals(dailyKcal: number, count: MealCount): Partial<Record<MealType, number>> {
  const meals = MEAL_PRESETS[count];
  const preset = DEFAULT_DISTRIBUTIONS[count];
  const presetTotal = meals.reduce((sum, meal) => sum + (preset[meal] ?? 0), 0);
  const distribution: Partial<Record<MealType, number>> = {};
  let assigned = 0;
  meals.forEach((meal, index) => {
    if (index === meals.length - 1) {
      distribution[meal] = Math.max(1, dailyKcal - assigned);
      return;
    }
    const value = Math.max(1, Math.round((dailyKcal * (preset[meal] ?? 0)) / presetTotal));
    distribution[meal] = value;
    assigned += value;
  });
  return distribution;
}
