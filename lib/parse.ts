import {
  CATEGORIES,
  COOK_METHODS,
  MEAL_TYPES,
  UNITS,
  type Category,
  type ComidaGuardada,
  type ComidasSeleccionadas,
  type CookMethod,
  type DishType,
  type Ingredient,
  type ListaCompraItem,
  type MealType,
  type NavidadCompraItem,
  type NavidadIngrediente,
  type NavidadPlato,
  type PlanDiario,
  type PlanSemana,
  type Producto,
  type Receta,
  type ScaledIngredient,
  type ShoppingOrigin,
  type Unit,
  isCategory,
  isCookMethod,
  isDishType,
  isMealType,
  isShoppingOrigin,
  isUnit,
  matchesMealPreset,
  mealsFromDistribution,
} from "@/lib/types";
import type { GymRoutine, GymRoutineExercise, GymWorkout, GymWorkoutSet } from "@/lib/gym";

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function asString(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function asHttpUrl(value: unknown): string | null {
  const text = asString(value);
  if (!text.startsWith("https://") && !text.startsWith("http://")) return null;
  return text;
}

export function asNumber(value: unknown, fallback = 0) {
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

export function asCategory(value: unknown): Category {
  const text = asString(value);
  return isCategory(text) ? text : "otros";
}

export function asMealType(value: unknown): MealType {
  const text = asString(value);
  return isMealType(text) ? text : "comida";
}

export function parseCookMethods(value: unknown): CookMethod[] {
  if (!Array.isArray(value)) return [];
  const found = new Set<CookMethod>();
  for (const item of value) {
    const text = asString(item);
    if (isCookMethod(text)) found.add(text);
  }
  const methods = COOK_METHODS.filter((method) => found.has(method));
  if (methods.includes("sin_coccion") && methods.length > 1) {
    return methods.filter((method) => method !== "sin_coccion");
  }
  return methods;
}

export function asDishType(value: unknown): DishType {
  const text = asString(value);
  return isDishType(text) ? text : "otro";
}

export function asShoppingOrigin(value: unknown): ShoppingOrigin {
  const text = asString(value);
  return isShoppingOrigin(text) ? text : "extra";
}

export function asUnit(value: unknown): Unit {
  const text = asString(value);
  return isUnit(text) ? text : "ud";
}

export function parseIngredient(value: unknown): Ingredient | null {
  const record = asRecord(value);
  if (!record) return null;
  const nombre = asString(record.nombre);
  if (!nombre) return null;
  const productoId = asString(record.producto_id);
  return {
    producto_id: productoId || null,
    nombre,
    gramos_base: Math.max(0, asNumber(record.gramos_base)),
    kcal_100g: Math.max(0, asNumber(record.kcal_100g)),
    proteinas_100g: Math.max(0, asNumber(record.proteinas_100g)),
    hidratos_100g: Math.max(0, asNumber(record.hidratos_100g)),
    grasas_100g: Math.max(0, asNumber(record.grasas_100g)),
  };
}

export function parseIngredients(value: unknown): Ingredient[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const ingredient = parseIngredient(item);
    return ingredient ? [ingredient] : [];
  });
}

export function parseProducto(value: unknown): Producto | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const nombre = asString(record.nombre);
  if (!id || !userId || !nombre) return null;
  const notas = asString(record.notas);
  return {
    id,
    user_id: userId,
    nombre,
    categoria: asCategory(record.categoria),
    kcal_100g: Math.max(0, asNumber(record.kcal_100g)),
    proteinas_100g: Math.max(0, asNumber(record.proteinas_100g)),
    hidratos_100g: Math.max(0, asNumber(record.hidratos_100g)),
    grasas_100g: Math.max(0, asNumber(record.grasas_100g)),
    notas: notas || null,
    created_at: asString(record.created_at),
  };
}

export function parseProductos(value: unknown): Producto[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const product = parseProducto(item);
    return product ? [product] : [];
  });
}

export function parseListaItem(value: unknown): ListaCompraItem | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  if (!id || !userId) return null;
  const producto = asRecord(record.productos);
  const custom = asString(record.nombre_custom);
  const joined = producto ? asString(producto.nombre) : "";
  const productoId = asString(record.producto_id);
  const notas = asString(record.notas);
  const supermarket = asString(record.supermercado_elegido);
  const chosenProduct = asString(record.producto_elegido);
  const estimated = record.precio_estimado;
  const estimatedPrice =
    estimated === null || estimated === undefined || estimated === ""
      ? null
      : asNumber(estimated, Number.NaN);
  const image = asHttpUrl(record.imagen_producto);
  return {
    id,
    user_id: userId,
    producto_id: productoId || null,
    nombre_custom: custom || null,
    categoria: asCategory(record.categoria),
    cantidad: Math.max(0, asNumber(record.cantidad)),
    unidad: asUnit(record.unidad),
    comprado: record.comprado === true,
    notas: notas || null,
    created_at: asString(record.created_at),
    nombre: joined || custom || "—",
    supermercado_elegido: supermarket || null,
    producto_elegido: chosenProduct || null,
    precio_estimado: estimatedPrice !== null && Number.isFinite(estimatedPrice) && estimatedPrice >= 0 ? estimatedPrice : null,
    imagen_producto: image,
  };
}

export function parseLista(value: unknown): ListaCompraItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = parseListaItem(item);
    return parsed ? [parsed] : [];
  });
}

export function parseReceta(value: unknown): Receta | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const nombre = asString(record.nombre);
  if (!id || !userId || !nombre) return null;
  const steps = Array.isArray(record.preparacion)
    ? record.preparacion.map((step) => asString(step)).filter(Boolean)
    : [];
  return {
    id,
    user_id: userId,
    nombre,
    tipo_comida: asMealType(record.tipo_comida),
    metodos_coccion: parseCookMethods(record.metodos_coccion),
    tiempo_min: Math.max(0, Math.round(asNumber(record.tiempo_min))),
    ingredientes: parseIngredients(record.ingredientes),
    preparacion: steps,
    imagen_url: asHttpUrl(record.imagen_url),
    enlace: asHttpUrl(record.enlace),
    created_at: asString(record.created_at),
  };
}

export function parseRecetas(value: unknown): Receta[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const recipe = parseReceta(item);
    return recipe ? [recipe] : [];
  });
}

export function parseNavidadIngrediente(value: unknown): NavidadIngrediente | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const platoId = asString(record.plato_id);
  const nombre = asString(record.nombre);
  const cantidad = asNumber(record.cantidad);
  if (!id || !userId || !platoId || !nombre || cantidad <= 0) return null;
  const notas = asString(record.notas);
  return {
    id,
    user_id: userId,
    plato_id: platoId,
    nombre,
    cantidad,
    unidad: asUnit(record.unidad),
    categoria: asCategory(record.categoria),
    notas: notas || null,
    created_at: asString(record.created_at),
  };
}

export function parseNavidadIngredientes(value: unknown): NavidadIngrediente[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const ingredient = parseNavidadIngrediente(item);
    return ingredient ? [ingredient] : [];
  });
}

export function parseNavidadPlato(value: unknown): NavidadPlato | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const nombre = asString(record.nombre);
  if (!id || !userId || !nombre) return null;
  const notas = asString(record.notas);
  const raciones = Math.max(1, Math.round(asNumber(record.raciones, 1)));
  return {
    id,
    user_id: userId,
    nombre,
    tipo: asDishType(record.tipo),
    enlace: asHttpUrl(record.enlace),
    raciones,
    notas: notas || null,
    created_at: asString(record.created_at),
    ingredientes: parseNavidadIngredientes(record.navidad_ingredientes ?? record.ingredientes),
  };
}

export function parseNavidadPlatos(value: unknown): NavidadPlato[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const dish = parseNavidadPlato(item);
    return dish ? [dish] : [];
  });
}

export function parseNavidadCompraItem(value: unknown): NavidadCompraItem | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const nombre = asString(record.nombre);
  const cantidad = asNumber(record.cantidad);
  if (!id || !userId || !nombre || cantidad <= 0) return null;
  const notas = asString(record.notas);
  return {
    id,
    user_id: userId,
    nombre,
    cantidad,
    unidad: asUnit(record.unidad),
    categoria: asCategory(record.categoria),
    origen: asShoppingOrigin(record.origen),
    comprado: record.comprado === true,
    notas: notas || null,
    created_at: asString(record.created_at),
  };
}

export function parseNavidadCompra(value: unknown): NavidadCompraItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = parseNavidadCompraItem(item);
    return parsed ? [parsed] : [];
  });
}

function parseScaledIngredient(value: unknown): ScaledIngredient | null {
  const ingredient = parseIngredient(value);
  const record = asRecord(value);
  if (!ingredient || !record) return null;
  return {
    ...ingredient,
    gramos: Math.max(0, asNumber(record.gramos, ingredient.gramos_base)),
  };
}

function parseScaledIngredients(value: unknown): ScaledIngredient[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const ingredient = parseScaledIngredient(item);
    return ingredient ? [ingredient] : [];
  });
}

function parseComidaGuardada(value: unknown): ComidaGuardada | null {
  const entry = asRecord(value);
  if (!entry) return null;
  const nombre = asString(entry.nombre);
  if (!nombre) return null;
  const recetaId = asString(entry.receta_id);
  const tiempo = asNumber(entry.tiempo_min, Number.NaN);
  return {
    nombre,
    kcal: Math.max(0, asNumber(entry.kcal)),
    proteinas: Math.max(0, asNumber(entry.proteinas)),
    hidratos: Math.max(0, asNumber(entry.hidratos)),
    grasas: Math.max(0, asNumber(entry.grasas)),
    receta_id: recetaId || null,
    tiempo_min: Number.isFinite(tiempo) && tiempo >= 0 ? Math.round(tiempo) : null,
    ingredientes: parseScaledIngredients(entry.ingredientes),
  };
}

export function parseComidas(value: unknown): ComidasSeleccionadas {
  const record = asRecord(value);
  if (!record) return {};
  const result: ComidasSeleccionadas = {};
  for (const meal of MEAL_TYPES) {
    const comida = parseComidaGuardada(record[meal]);
    if (comida) result[meal] = comida;
  }
  return result;
}

export function parseDistribucion(value: unknown): Partial<Record<MealType, number>> | null {
  const record = asRecord(value);
  if (!record) return null;
  const distribution: Partial<Record<MealType, number>> = {};
  for (const meal of MEAL_TYPES) {
    if (!(meal in record) || record[meal] == null || record[meal] === "") continue;
    const kcal = asNumber(record[meal], Number.NaN);
    if (!Number.isFinite(kcal) || kcal <= 0 || kcal > 20000) return null;
    distribution[meal] = Math.round(kcal);
  }
  const meals = mealsFromDistribution(distribution);
  if (!matchesMealPreset(meals)) return null;
  return distribution;
}

export function parsePlan(value: unknown): PlanDiario | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const fecha = asString(record.fecha);
  const nombre = asString(record.nombre) || (fecha ? `Plan ${fecha}` : "Plan");
  const distribucion = parseDistribucion(record.distribucion_kcal);
  if (!id || !userId || !distribucion) return null;
  return {
    id,
    user_id: userId,
    nombre,
    fecha: fecha || null,
    objetivo_kcal: Math.max(0, asNumber(record.objetivo_kcal)),
    distribucion_kcal: distribucion,
    comidas_seleccionadas: parseComidas(record.comidas_seleccionadas),
    created_at: asString(record.created_at),
  };
}

export function parsePlanes(value: unknown): PlanDiario[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const plan = parsePlan(item);
    return plan ? [plan] : [];
  });
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parsePlanSemana(value: unknown): PlanSemana | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const fecha = asString(record.fecha).slice(0, 10);
  const planId = asString(record.plan_id);
  if (!id || !userId || !planId || !ISO_DATE.test(fecha)) return null;
  return {
    id,
    user_id: userId,
    fecha,
    plan_id: planId,
    created_at: asString(record.created_at),
  };
}

export function parsePlanesSemana(value: unknown): PlanSemana[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const assignment = parsePlanSemana(item);
    return assignment ? [assignment] : [];
  });
}

export function parseGymRoutine(value: unknown): GymRoutine | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const nombre = asString(record.nombre);
  if (!id || !userId || !nombre) return null;
  return {
    id,
    user_id: userId,
    nombre,
    created_at: asString(record.created_at),
    updated_at: asString(record.updated_at),
  };
}

export function parseGymRoutines(value: unknown): GymRoutine[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const routine = parseGymRoutine(item);
    return routine ? [routine] : [];
  });
}

export function parseGymRoutineExercise(value: unknown): GymRoutineExercise | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const rutinaId = asString(record.rutina_id);
  const userId = asString(record.user_id);
  const exerciseId = asString(record.exercise_id);
  if (!id || !rutinaId || !userId || !exerciseId) return null;
  return {
    id,
    rutina_id: rutinaId,
    user_id: userId,
    exercise_id: exerciseId,
    orden: Math.max(0, Math.round(asNumber(record.orden))),
    series_objetivo: Math.max(1, Math.round(asNumber(record.series_objetivo, 3))),
    reps_objetivo: Math.max(1, Math.round(asNumber(record.reps_objetivo, 10))),
    peso_objetivo_kg: Math.max(0, asNumber(record.peso_objetivo_kg)),
    descanso_seg: Math.max(0, Math.round(asNumber(record.descanso_seg, 90))),
    created_at: asString(record.created_at),
  };
}

export function parseGymRoutineExercises(value: unknown): GymRoutineExercise[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const exercise = parseGymRoutineExercise(item);
    return exercise ? [exercise] : [];
  });
}

export function parseGymWorkout(value: unknown): GymWorkout | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const userId = asString(record.user_id);
  const nombre = asString(record.nombre);
  if (!id || !userId || !nombre) return null;
  const rutinaId = asString(record.rutina_id);
  const finished = asString(record.finalizado_at);
  return {
    id,
    user_id: userId,
    rutina_id: rutinaId || null,
    nombre,
    iniciado_at: asString(record.iniciado_at),
    finalizado_at: finished || null,
    duracion_seg: Math.max(0, Math.round(asNumber(record.duracion_seg))),
    volumen_total: Math.max(0, asNumber(record.volumen_total)),
    created_at: asString(record.created_at),
  };
}

export function parseGymWorkouts(value: unknown): GymWorkout[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const workout = parseGymWorkout(item);
    return workout ? [workout] : [];
  });
}

export function parseGymWorkoutSet(value: unknown): GymWorkoutSet | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const workoutId = asString(record.entrenamiento_id);
  const userId = asString(record.user_id);
  const exerciseId = asString(record.exercise_id);
  if (!id || !workoutId || !userId || !exerciseId) return null;
  return {
    id,
    entrenamiento_id: workoutId,
    user_id: userId,
    exercise_id: exerciseId,
    orden_ejercicio: Math.max(0, Math.round(asNumber(record.orden_ejercicio))),
    serie_num: Math.max(1, Math.round(asNumber(record.serie_num, 1))),
    peso_kg: Math.max(0, asNumber(record.peso_kg)),
    reps: Math.max(0, Math.round(asNumber(record.reps))),
    completada: record.completada === true,
    created_at: asString(record.created_at),
  };
}

export function parseGymWorkoutSets(value: unknown): GymWorkoutSet[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const set = parseGymWorkoutSet(item);
    return set ? [set] : [];
  });
}

export const categoryList: readonly Category[] = CATEGORIES;
export const unitList: readonly Unit[] = UNITS;
