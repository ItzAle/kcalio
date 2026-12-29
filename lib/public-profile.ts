import { cacheLife, cacheTag } from "next/cache";
import { asNumber, asRecord, asString } from "@/lib/parse";
import {
  isUsername,
  normalizeUsername,
  parseCommunityRecipes,
  parseProfile,
  type CommunityRecipe,
  type ProfileRow,
} from "@/lib/social";
import { createAdminClient } from "@/lib/supabase/admin";

export type PublicProfileIngredient = {
  id: string;
  receta_global_id: string | null;
  nombre: string;
  gramos: number | null;
};

export type PublicProfilePayload = {
  profile: ProfileRow;
  recipes: CommunityRecipe[];
  ingredients: PublicProfileIngredient[];
  followers: number;
  following: number;
};

function parseIngredients(value: unknown): PublicProfileIngredient[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];
    const id = asString(record.id);
    const nombre = asString(record.nombre);
    if (!id || !nombre) return [];
    const recetaId = asString(record.receta_global_id);
    return [
      {
        id,
        receta_global_id: recetaId || null,
        nombre,
        gramos: record.gramos == null ? null : asNumber(record.gramos),
      },
    ];
  });
}

async function fetchPublicProfile(username: string): Promise<PublicProfilePayload | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const requested = normalizeUsername(username);
  if (!isUsername(requested)) return null;

  const { data: profileData, error: profileError } = await admin
    .from("perfiles")
    .select("user_id, username, display_name, bio, ciudad, intereses")
    .eq("username", requested)
    .maybeSingle();
  if (profileError) return null;
  const profile = parseProfile(profileData);
  if (!profile) return null;

  const [recipeResult, ingredientResult, followerResult, followingResult] = await Promise.all([
    admin.from("recetas_globales").select("*").eq("user_id", profile.user_id).order("created_at", { ascending: false }),
    admin
      .from("ingredientes_globales")
      .select("id, receta_global_id, nombre, gramos")
      .eq("user_id", profile.user_id),
    admin.from("seguimientos").select("*", { count: "exact", head: true }).eq("followed_id", profile.user_id),
    admin.from("seguimientos").select("*", { count: "exact", head: true }).eq("follower_id", profile.user_id),
  ]);
  if (recipeResult.error || ingredientResult.error) return null;

  return {
    profile,
    recipes: parseCommunityRecipes(recipeResult.data),
    ingredients: parseIngredients(ingredientResult.data),
    followers: followerResult.count ?? 0,
    following: followingResult.count ?? 0,
  };
}

export async function loadCachedPublicProfile(username: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag(`public-profile:${normalizeUsername(username)}`);
  return fetchPublicProfile(username);
}
