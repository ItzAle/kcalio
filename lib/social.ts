import type { SupabaseClient } from "@supabase/supabase-js";
import { asHttpUrl, asMealType, asNumber, asRecord, asString, parseIngredients } from "@/lib/parse";
import type { Ingredient, MealType } from "@/lib/types";

export const USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;

export function normalizeUsername(value: string) {
  return value.trim().toLowerCase();
}

export function isUsername(value: string) {
  return USERNAME_PATTERN.test(value);
}

export type CommunityRecipe = {
  id: string;
  user_id: string;
  nombre: string;
  tipo_comida: MealType;
  tiempo_min: number;
  preparacion: string[];
  ingredientes: Ingredient[];
  imagen_url: string | null;
  created_at: string;
};

export type ProfileRow = {
  user_id: string;
  username: string;
};

export type VoteRow = {
  user_id: string;
  receta_global_id: string;
  created_at: string;
};

export type SocialFailure = "invalid" | "taken" | "missing" | "error";

export function missingSocial(message: string) {
  const lower = message.toLowerCase();
  return (
    lower.includes("perfiles") ||
    lower.includes("votos_recetas") ||
    lower.includes("seguimientos") ||
    lower.includes("username_disponible")
  );
}

function failure(message: string, code?: string): SocialFailure {
  if (code === "23505" || message.toLowerCase().includes("username_taken")) return "taken";
  if (missingSocial(message)) return "missing";
  return "error";
}

export function parseCommunityRecipes(value: unknown): CommunityRecipe[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];
    const id = asString(record.id);
    const userId = asString(record.user_id);
    const nombre = asString(record.nombre);
    const createdAt = asString(record.created_at);
    if (!id || !userId || !nombre || !createdAt) return [];
    const preparacion = Array.isArray(record.preparacion)
      ? record.preparacion.map((step) => asString(step)).filter(Boolean)
      : [];
    return [
      {
        id,
        user_id: userId,
        nombre,
        tipo_comida: asMealType(record.tipo_comida),
        tiempo_min: Math.max(0, Math.round(asNumber(record.tiempo_min))),
        preparacion,
        ingredientes: parseIngredients(record.ingredientes),
        imagen_url: asHttpUrl(record.imagen_url),
        created_at: createdAt,
      },
    ];
  });
}

export function parseProfiles(value: unknown): ProfileRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];
    const userId = asString(record.user_id);
    const username = normalizeUsername(asString(record.username));
    if (!userId || !isUsername(username)) return [];
    return [{ user_id: userId, username }];
  });
}

export function parseVotes(value: unknown): VoteRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];
    const userId = asString(record.user_id);
    const recipeId = asString(record.receta_global_id);
    const createdAt = asString(record.created_at);
    if (!userId || !recipeId || !createdAt) return [];
    return [{ user_id: userId, receta_global_id: recipeId, created_at: createdAt }];
  });
}

export function currentMonthRange(now = new Date()) {
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return { start, end };
}

export function recipeGroupKey(recipe: Pick<CommunityRecipe, "user_id" | "nombre">) {
  return `${recipe.user_id}\n${recipe.nombre.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

export function collapseCommunityRecipes(recipes: CommunityRecipe[], votes: Map<string, number>) {
  const chosen = new Map<string, CommunityRecipe>();
  for (const recipe of recipes) {
    const key = recipeGroupKey(recipe);
    const current = chosen.get(key);
    if (!current) {
      chosen.set(key, recipe);
      continue;
    }
    const currentVotes = votes.get(current.id) ?? 0;
    const nextVotes = votes.get(recipe.id) ?? 0;
    if (nextVotes > currentVotes || (nextVotes === currentVotes && recipe.created_at > current.created_at)) {
      chosen.set(key, recipe);
    }
  }
  return recipes.filter((recipe) => chosen.get(recipeGroupKey(recipe))?.id === recipe.id);
}

export function indexVotes(votes: VoteRow[], voterId: string, now = new Date()) {
  const { start, end } = currentMonthRange(now);
  const total = new Map<string, number>();
  const month = new Map<string, number>();
  const voted = new Set<string>();
  for (const vote of votes) {
    total.set(vote.receta_global_id, (total.get(vote.receta_global_id) ?? 0) + 1);
    const at = new Date(vote.created_at);
    if (at >= start && at < end) {
      month.set(vote.receta_global_id, (month.get(vote.receta_global_id) ?? 0) + 1);
    }
    if (vote.user_id === voterId) voted.add(vote.receta_global_id);
  }
  return { total, month, voted };
}

export async function usernameAvailable(
  supabase: SupabaseClient,
  candidate: string,
  exceptUser?: string,
) {
  const { data, error } = await supabase.rpc("username_disponible", {
    candidate,
    except_user: exceptUser ?? null,
  });
  if (error) return { available: false, error: error.message };
  return { available: data === true, error: "" };
}

export async function saveUsername(
  supabase: SupabaseClient,
  userId: string,
  username: string,
  mode: "insert" | "update",
): Promise<SocialFailure | null> {
  const name = normalizeUsername(username);
  if (!isUsername(name)) return "invalid";
  const result =
    mode === "insert"
      ? await supabase.from("perfiles").insert({ user_id: userId, username: name })
      : await supabase.from("perfiles").update({ username: name }).eq("user_id", userId);
  if (!result.error) return null;
  return failure(result.error.message, result.error.code);
}

export async function toggleVote(
  supabase: SupabaseClient,
  userId: string,
  recipeId: string,
  voted: boolean,
): Promise<SocialFailure | null> {
  const result = voted
    ? await supabase.from("votos_recetas").delete().eq("user_id", userId).eq("receta_global_id", recipeId)
    : await supabase.from("votos_recetas").insert({ user_id: userId, receta_global_id: recipeId });
  if (!result.error) return null;
  if (!voted && result.error.code === "23505") return null;
  return failure(result.error.message, result.error.code);
}

export async function setFollow(
  supabase: SupabaseClient,
  followerId: string,
  followedId: string,
  follow: boolean,
): Promise<SocialFailure | null> {
  if (followerId === followedId) return "error";
  const result = follow
    ? await supabase.from("seguimientos").insert({ follower_id: followerId, followed_id: followedId })
    : await supabase
        .from("seguimientos")
        .delete()
        .eq("follower_id", followerId)
        .eq("followed_id", followedId);
  if (!result.error) return null;
  if (follow && result.error.code === "23505") return null;
  return failure(result.error.message, result.error.code);
}
