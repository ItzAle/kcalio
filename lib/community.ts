import type { SupabaseClient } from "@supabase/supabase-js";
import type { IngestResult } from "@/lib/ingest";
import type { Locale, Receta } from "@/lib/types";

function communityIngredients(userId: string, recetaId: string, recipe: Receta) {
  return recipe.ingredientes
    .filter((ingredient) => ingredient.nombre.trim())
    .map((ingredient) => ({
      user_id: userId,
      receta_global_id: recetaId,
      nombre: ingredient.nombre.trim(),
      origen: "receta" as const,
      gramos: ingredient.gramos_base,
      cantidad: null,
      unidad: "g" as const,
      categoria: null,
      kcal_100g: ingredient.kcal_100g,
      proteinas_100g: ingredient.proteinas_100g,
      hidratos_100g: ingredient.hidratos_100g,
      grasas_100g: ingredient.grasas_100g,
    }));
}

export async function shareRecipe(
  supabase: SupabaseClient,
  userId: string,
  locale: Locale,
  recipe: Receta,
) {
  const payload = {
    nombre: recipe.nombre.trim(),
    tipo_comida: recipe.tipo_comida,
    metodos_coccion: recipe.metodos_coccion,
    tiempo_min: recipe.tiempo_min,
    ingredientes: recipe.ingredientes,
    preparacion: recipe.preparacion.map((step) => step.trim()).filter(Boolean),
    locale,
    imagen_url: recipe.imagen_url,
    enlace: recipe.enlace,
    origen_receta_id: recipe.id,
  };

  const existing = await supabase
    .from("recetas_globales")
    .select("id")
    .eq("origen_receta_id", recipe.id)
    .eq("user_id", userId)
    .maybeSingle();
  if (existing.error) return existing.error.message;

  let recetaId = "";
  const currentId = existing.data && typeof existing.data.id === "string" ? existing.data.id : "";
  if (currentId) {
    recetaId = currentId;
    const { error } = await supabase.from("recetas_globales").update(payload).eq("id", recetaId).eq("user_id", userId);
    if (error) return error.message;
    const { error: deleteError } = await supabase
      .from("ingredientes_globales")
      .delete()
      .eq("receta_global_id", recetaId)
      .eq("user_id", userId);
    if (deleteError) return deleteError.message;
  } else {
    const { data, error } = await supabase
      .from("recetas_globales")
      .insert({ ...payload, user_id: userId })
      .select("id")
      .single();
    if (error) return error.message;
    recetaId = typeof data.id === "string" ? data.id : "";
  }

  if (!recetaId) return "missing id";
  const rows = communityIngredients(userId, recetaId, recipe);
  if (rows.length === 0) return null;
  const { error: ingredientError } = await supabase.from("ingredientes_globales").insert(rows);
  return ingredientError ? ingredientError.message : null;
}

export async function publishCommunity(supabase: SupabaseClient, userId: string, result: IngestResult) {
  if (result.products.length > 0) {
    const { error } = await supabase.from("ingredientes_globales").insert(
      result.products
        .filter((product) => product.nombre.trim())
        .map((product) => ({
          user_id: userId,
          receta_global_id: null,
          nombre: product.nombre.trim(),
          origen: "compra",
          gramos: product.unidad === "g" ? product.cantidad : null,
          cantidad: product.cantidad,
          unidad: product.unidad,
          categoria: product.categoria,
          kcal_100g: product.kcal_100g,
          proteinas_100g: product.proteinas_100g,
          hidratos_100g: product.hidratos_100g,
          grasas_100g: product.grasas_100g,
        })),
    );
    if (error) return error.message;
  }

  return null;
}
