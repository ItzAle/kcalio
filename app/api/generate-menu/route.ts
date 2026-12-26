import { GoogleGenAI } from "@google/genai";
import { foodAllowed, keepAllowedNames, loadCookContext } from "@/lib/cook-context";
import { generateStructuredJson, IngestFailure } from "@/lib/gemini-ingest";
import { normalizeName } from "@/lib/ingest";
import { buildMenu, optionFromRecipe, recipesFromRows } from "@/lib/menu";
import { rememberIngredients, stockFromIngredients } from "@/lib/pantry";
import { asRecord, asString, parseDistribucion, parseProductos } from "@/lib/parse";
import {
  createManyPrompt,
  createManyResponseSchema,
  parseCreatedRecipes,
  type BriefIngredient,
} from "@/lib/recipe-ai";
import { createClient } from "@/lib/supabase/server";
import {
  DEFAULT_DISTRIBUTION,
  isLocale,
  mealsFromDistribution,
  type Locale,
  type MealType,
  type Receta,
} from "@/lib/types";

export const maxDuration = 180;

function schemaError(message: string) {
  const lower = message.toLowerCase();
  return (
    lower.includes("merienda") ||
    lower.includes("tipo_comida") ||
    lower.includes("nombre") ||
    lower.includes("schema") ||
    lower.includes("column")
  );
}

function productsAsContext(products: ReturnType<typeof parseProductos>): BriefIngredient[] {
  return products.slice(0, 60).map((product) => ({
    nombre: product.nombre,
    kcal_100g: product.kcal_100g,
    proteinas_100g: product.proteinas_100g,
    hidratos_100g: product.hidratos_100g,
    grasas_100g: product.grasas_100g,
  }));
}

async function fillMealRecipes(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  locale: Locale,
  meal: MealType,
  needed: number,
  existingNames: string[],
  context: BriefIngredient[],
  cook: Awaited<ReturnType<typeof loadCookContext>>,
  ai: GoogleGenAI,
  model: string,
): Promise<Receta[]> {
  const text = await generateStructuredJson(
    ai,
    model,
    [{ text: createManyPrompt(locale, meal, needed, existingNames, context, cook) }],
    createManyResponseSchema,
  );
  const created = parseCreatedRecipes(JSON.parse(text), meal, needed);
  const saved: Receta[] = [];
  for (const recipe of created) {
    const ingredientes = keepAllowedNames(recipe.ingredientes, cook);
    if (ingredientes.length < 2) continue;
    const remembered = await rememberIngredients(supabase, userId, stockFromIngredients(ingredientes));
    if (remembered.error) {
      console.error("generate-menu remember", remembered.error.slice(0, 300));
    }
    const linked = ingredientes.map((ingredient) => ({
      ...ingredient,
      producto_id: remembered.ids.get(normalizeName(ingredient.nombre)) ?? ingredient.producto_id,
    }));
    const { data, error } = await supabase
      .from("recetas")
      .insert({
        user_id: userId,
        nombre: recipe.nombre,
        tipo_comida: meal,
        metodos_coccion: recipe.metodos_coccion,
        tiempo_min: recipe.tiempo_min,
        ingredientes: linked,
        preparacion: recipe.preparacion,
      })
      .select("id, user_id, nombre, tipo_comida, metodos_coccion, tiempo_min, ingredientes, preparacion, created_at")
      .single();
    if (error) {
      if (schemaError(error.message)) {
        throw new Error("schema");
      }
      console.error("generate-menu insert", error.message.slice(0, 300));
      continue;
    }
    const parsed = recipesFromRows(data ? [data] : []);
    if (parsed[0]) saved.push(parsed[0]);
  }
  return saved;
}

export async function POST(request: Request) {
  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return Response.json({ error: "config" }, { status: 500 });
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const record = asRecord(body);
  const localeText = asString(record?.locale);
  const locale: Locale = isLocale(localeText) ? localeText : "es";
  const distribution =
    parseDistribucion(record?.distribucion) ??
    (record?.distribucion == null ? DEFAULT_DISTRIBUTION : null);
  if (!distribution) {
    return Response.json({ error: "invalid_distribution" }, { status: 400 });
  }

  const [recipesResult, productsResult] = await Promise.all([
    supabase
      .from("recetas")
      .select("id, user_id, nombre, tipo_comida, metodos_coccion, tiempo_min, ingredientes, preparacion, created_at")
      .order("created_at", { ascending: false }),
    supabase.from("productos").select("*").order("nombre"),
  ]);

  if (recipesResult.error || productsResult.error) {
    return Response.json({ error: "supabase" }, { status: 500 });
  }

  let recipes = recipesFromRows(recipesResult.data);
  const products = parseProductos(productsResult.data);
  const tomas = mealsFromDistribution(distribution);
  const cook = await loadCookContext(supabase, data.user.id);
  const context = productsAsContext(products).filter((item) => foodAllowed(item.nombre, cook));

  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL;
  const ai = apiKey && model ? new GoogleGenAI({ apiKey }) : null;

  try {
    for (const meal of tomas) {
      const current = recipes.filter((recipe) => recipe.tipo_comida === meal);
      const usable = current.filter((recipe) => optionFromRecipe(recipe, distribution[meal] ?? 0));
      const needed = Math.max(0, 3 - usable.length);
      if (needed === 0 || !ai || !model) continue;
      const generated = await fillMealRecipes(
        supabase,
        data.user.id,
        locale,
        meal,
        needed,
        recipes.map((recipe) => recipe.nombre),
        context,
        cook,
        ai,
        model,
      );
      recipes = [...generated, ...recipes];
    }
  } catch (error) {
    if (error instanceof Error && error.message === "schema") {
      return Response.json({ error: "schema" }, { status: 500 });
    }
    if (error instanceof IngestFailure) {
      const menu = buildMenu(distribution, recipes);
      const hasAny = tomas.some((meal) => (menu.comidas[meal] ?? []).length > 0);
      if (!hasAny) {
        return Response.json({ error: error.code }, { status: 502 });
      }
    } else {
      const message = error instanceof Error ? error.message : "";
      console.error("generate-menu", message.slice(0, 500));
    }
  }

  return Response.json(buildMenu(distribution, recipes));
}
