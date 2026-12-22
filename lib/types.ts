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

export const MEAL_TYPES = ["desayuno", "almuerzo", "comida", "cena"] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const DISH_TYPES = ["canape", "plato", "postre", "bebida", "otro"] as const;
export type DishType = (typeof DISH_TYPES)[number];

export const SHOPPING_ORIGINS = ["plato", "extra"] as const;
export type ShoppingOrigin = (typeof SHOPPING_ORIGINS)[number];

export const UNITS = ["g", "kg", "ml", "l", "ud"] as const;
export type Unit = (typeof UNITS)[number];

export const DEFAULT_DISTRIBUTION: Record<MealType, number> = {
  desayuno: 490,
  almuerzo: 370,
  comida: 700,
  cena: 740,
};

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
};

export type Receta = {
  id: string;
  user_id: string;
  nombre: string;
  tipo_comida: MealType;
  tiempo_min: number;
  ingredientes: Ingredient[];
  preparacion: string[];
  imagen_url: string | null;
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
};

export type ComidasSeleccionadas = Partial<Record<MealType, ComidaGuardada>>;

export type PlanDiario = {
  id: string;
  user_id: string;
  fecha: string;
  objetivo_kcal: number;
  distribucion_kcal: Record<MealType, number>;
  comidas_seleccionadas: ComidasSeleccionadas;
  created_at: string;
};

export type MenuOption = {
  id: string;
  source: "receta" | "producto";
  nombre: string;
  tipo_comida: MealType;
  tiempo_min: number | null;
  ingredientes: ScaledIngredient[];
  totales: Macros;
};

export type MenuResponse = {
  distribucion: Record<MealType, number>;
  total: number;
  comidas: Record<MealType, MenuOption[]>;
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

export function isDishType(value: string): value is DishType {
  return DISH_TYPES.some((dish) => dish === value);
}

export function isShoppingOrigin(value: string): value is ShoppingOrigin {
  return SHOPPING_ORIGINS.some((origin) => origin === value);
}

export function isUnit(value: string): value is Unit {
  return UNITS.some((unit) => unit === value);
}
