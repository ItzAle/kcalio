export const LOCALES = ["es", "en"] as const;
export type Locale = (typeof LOCALES)[number];

export const CATEGORIES = [
  "verduras",
  "frutas",
  "carnes",
  "pescados",
  "lacteos",
  "cereales",
  "legumbres",
  "huevos",
  "frutos_secos",
  "aceites",
  "bebidas",
  "otros",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const MEAL_TYPES = ["desayuno", "almuerzo", "comida", "merienda", "cena"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const COOK_METHODS = [
  "horno",
  "sarten",
  "air_fryer",
  "olla",
  "microondas",
  "plancha",
  "vapor",
  "sin_coccion",
] as const;
export type CookMethod = (typeof COOK_METHODS)[number];

export const MEAL_COUNTS = [3, 4, 5] as const;
export type MealCount = (typeof MEAL_COUNTS)[number];

export const MEAL_PRESETS: Record<MealCount, readonly MealType[]> = {
  3: ["desayuno", "comida", "cena"],
  4: ["desayuno", "almuerzo", "comida", "cena"],
  5: ["desayuno", "almuerzo", "comida", "merienda", "cena"],
};

export const DISH_TYPES = ["canape", "plato", "postre", "bebida", "otro"] as const;
export type DishType = (typeof DISH_TYPES)[number];

export const SHOPPING_ORIGINS = ["plato", "extra"] as const;
export type ShoppingOrigin = (typeof SHOPPING_ORIGINS)[number];

export const UNITS = ["g", "kg", "ml", "l", "ud"] as const;
export type Unit = (typeof UNITS)[number];

export const COOKING_INTERESTS = [
  "casera",
  "rapida",
  "batch",
  "reposteria",
  "internacional",
  "saludable",
] as const;
export type CookingInterest = (typeof COOKING_INTERESTS)[number];

export const NUTRITION_GOALS = ["perder", "mantener", "ganar", "ganar_peso", "comer_mejor"] as const;
export type NutritionGoal = (typeof NUTRITION_GOALS)[number];

export const BODY_SEXES = ["hombre", "mujer", "otro"] as const;
export type BodySex = (typeof BODY_SEXES)[number];

export const TRAINING_PLACES = ["gimnasio", "casa", "ambos"] as const;
export type TrainingPlace = (typeof TRAINING_PLACES)[number];

export const TRAINING_ZONES = [
  "chest",
  "back",
  "upper legs",
  "shoulders",
  "upper arms",
  "waist",
  "cardio",
  "full body",
] as const;
export type TrainingZone = (typeof TRAINING_ZONES)[number];

export const HOME_EQUIPMENT = [
  "bodyweight",
  "dumbbell",
  "kettlebell",
  "resistance band",
  "barbell",
  "EZ bar",
  "medicine ball",
  "stability ball",
  "ab wheel",
  "rope",
  "weighted",
  "suspension trainer",
  "bosu ball",
  "roller",
  "towel",
] as const;
export type HomeEquipment = (typeof HOME_EQUIPMENT)[number];

export const TRAINING_DAYS = [2, 3, 4, 5, 6] as const;
export type TrainingDays = (typeof TRAINING_DAYS)[number];

export const TRAINING_STYLES = ["fuerza", "hipertrofia", "resistencia", "mixto"] as const;
export type TrainingStyle = (typeof TRAINING_STYLES)[number];

export const DIET_TYPES = ["omnivora", "vegetariana", "vegana", "pescetariana"] as const;
export type DietType = (typeof DIET_TYPES)[number];

export const ALLERGIES = ["gluten", "lactosa", "frutos_secos", "huevo", "marisco", "soja"] as const;
export type Allergy = (typeof ALLERGIES)[number];

export const FOOD_PREFERENCES = ["picante", "sin_picante", "pocos_ingredientes", "alto_proteina"] as const;
export type FoodPreference = (typeof FOOD_PREFERENCES)[number];

export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 40;
export const BIO_MAX = 160;
export const CITY_MAX = 60;

export const DEFAULT_DISTRIBUTIONS: Record<MealCount, Partial<Record<MealType, number>>> = {
  3: { desayuno: 700, comida: 850, cena: 750 },
  4: { desayuno: 490, almuerzo: 370, comida: 700, cena: 740 },
  5: { desayuno: 450, almuerzo: 250, comida: 700, merienda: 250, cena: 650 },
};

export const DEFAULT_DISTRIBUTION = DEFAULT_DISTRIBUTIONS[4];

export const PLAN_NAME_MAX = 80;

export type Macros = {
  kcal: number;
  proteinas: number;
  hidratos: number;
  grasas: number;
};

export type Ingredient = {
  producto_id: string | null;
  nombre: string;
  gramos_base: number;
  kcal_100g: number;
  proteinas_100g: number;
  hidratos_100g: number;
  grasas_100g: number;
};

export type ScaledIngredient = Ingredient & { gramos: number };

export type Producto = {
  id: string;
  user_id: string;
  nombre: string;
  categoria: Category;
  kcal_100g: number;
  proteinas_100g: number;
  hidratos_100g: number;
  grasas_100g: number;
  notas: string | null;
  created_at: string;
};

export type ListaCompraItem = {
  id: string;
  user_id: string;
  producto_id: string | null;
  nombre_custom: string | null;
  categoria: Category;
  cantidad: number;
  unidad: Unit;
  comprado: boolean;
  notas: string | null;
  created_at: string;
  nombre: string;
  supermercado_elegido: string | null;
  producto_elegido: string | null;
  precio_estimado: number | null;
  imagen_producto: string | null;
};

export type Receta = {
  id: string;
  user_id: string;
  nombre: string;
  tipo_comida: MealType;
  metodos_coccion: CookMethod[];
  tiempo_min: number;
  ingredientes: Ingredient[];
  preparacion: string[];
  imagen_url: string | null;
  enlace: string | null;
  created_at: string;
};

export type NavidadIngrediente = {
  id: string;
  user_id: string;
  plato_id: string;
  nombre: string;
  cantidad: number;
  unidad: Unit;
  categoria: Category;
  notas: string | null;
  created_at: string;
};

export type NavidadPlato = {
  id: string;
  user_id: string;
  nombre: string;
  tipo: DishType;
  enlace: string | null;
  raciones: number;
  notas: string | null;
  created_at: string;
  ingredientes: NavidadIngrediente[];
};

export type NavidadCompraItem = {
  id: string;
  user_id: string;
  nombre: string;
  cantidad: number;
  unidad: Unit;
  categoria: Category;
  origen: ShoppingOrigin;
  comprado: boolean;
  notas: string | null;
  created_at: string;
};

export type ComidaGuardada = {
  nombre: string;
  kcal: number;
  proteinas: number;
  hidratos: number;
  grasas: number;
  receta_id: string | null;
  tiempo_min: number | null;
  ingredientes: ScaledIngredient[];
};

export type ComidasSeleccionadas = Partial<Record<MealType, ComidaGuardada>>;

export type PlanDiario = {
  id: string;
  user_id: string;
  nombre: string;
  fecha: string | null;
  objetivo_kcal: number;
  distribucion_kcal: Partial<Record<MealType, number>>;
  comidas_seleccionadas: ComidasSeleccionadas;
  created_at: string;
};

export type PlanSemana = {
  id: string;
  user_id: string;
  fecha: string;
  plan_id: string;
  created_at: string;
};

export type MenuOption = {
  id: string;
  source: "receta";
  nombre: string;
  tipo_comida: MealType;
  tiempo_min: number | null;
  ingredientes: ScaledIngredient[];
  totales: Macros;
};

export type MenuResponse = {
  distribucion: Partial<Record<MealType, number>>;
  total: number;
  tomas: MealType[];
  comidas: Partial<Record<MealType, MenuOption[]>>;
};

export function isLocale(value: string): value is Locale {
  return LOCALES.some((locale) => locale === value);
}

export function isCategory(value: string): value is Category {
  return CATEGORIES.some((category) => category === value);
}

export function isMealType(value: string): value is MealType {
  return MEAL_TYPES.some((meal) => meal === value);
}

export function isCookMethod(value: string): value is CookMethod {
  return COOK_METHODS.some((method) => method === value);
}

export function toggleCookMethod(current: readonly CookMethod[], method: CookMethod): CookMethod[] {
  if (method === "sin_coccion") {
    return current.includes("sin_coccion") ? [] : ["sin_coccion"];
  }
  const withoutNone = current.filter((item) => item !== "sin_coccion");
  const selected = new Set<CookMethod>(withoutNone);
  if (selected.has(method)) selected.delete(method);
  else selected.add(method);
  return COOK_METHODS.filter((item) => selected.has(item));
}

export function isMealCount(value: number): value is MealCount {
  return MEAL_COUNTS.some((count) => count === value);
}

export function mealsForCount(count: MealCount): MealType[] {
  return [...MEAL_PRESETS[count]];
}

export function mealCountFromMeals(meals: readonly MealType[]): MealCount {
  if (meals.length === 3 || meals.length === 5) return meals.length;
  return 4;
}

export function mealsFromDistribution(distribution: Partial<Record<MealType, number>>): MealType[] {
  return MEAL_TYPES.filter((meal) => (distribution[meal] ?? 0) > 0);
}

export function mealCountFromDistribution(
  distribution: Partial<Record<MealType, number>>,
): MealCount {
  return mealCountFromMeals(mealsFromDistribution(distribution));
}

export function distributionForCount(count: MealCount): Partial<Record<MealType, number>> {
  return { ...DEFAULT_DISTRIBUTIONS[count] };
}

export function matchesMealPreset(meals: readonly MealType[]): boolean {
  const count = mealCountFromMeals(meals);
  const preset = MEAL_PRESETS[count];
  return meals.length === preset.length && preset.every((meal, index) => meal === meals[index]);
}

export function isDishType(value: string): value is DishType {
  return DISH_TYPES.some((dish) => dish === value);
}

export function isShoppingOrigin(value: string): value is ShoppingOrigin {
  return SHOPPING_ORIGINS.some((origin) => origin === value);
}

export function isUnit(value: string): value is Unit {
  return UNITS.some((unit) => unit === value);
}

export function isCookingInterest(value: string): value is CookingInterest {
  return COOKING_INTERESTS.some((interest) => interest === value);
}

export function isNutritionGoal(value: string): value is NutritionGoal {
  return NUTRITION_GOALS.some((goal) => goal === value);
}

export function isBodySex(value: string): value is BodySex {
  return BODY_SEXES.some((item) => item === value);
}

export function isTrainingPlace(value: string): value is TrainingPlace {
  return TRAINING_PLACES.some((item) => item === value);
}

export function isTrainingZone(value: string): value is TrainingZone {
  return TRAINING_ZONES.some((item) => item === value);
}

export function isHomeEquipment(value: string): value is HomeEquipment {
  return HOME_EQUIPMENT.some((item) => item === value);
}

export function isTrainingDays(value: number): value is TrainingDays {
  return TRAINING_DAYS.some((item) => item === value);
}

export function isTrainingStyle(value: string): value is TrainingStyle {
  return TRAINING_STYLES.some((item) => item === value);
}

export function isDietType(value: string): value is DietType {
  return DIET_TYPES.some((diet) => diet === value);
}

export function isAllergy(value: string): value is Allergy {
  return ALLERGIES.some((allergy) => allergy === value);
}

export function isFoodPreference(value: string): value is FoodPreference {
  return FOOD_PREFERENCES.some((preference) => preference === value);
}
