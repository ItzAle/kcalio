import type { SupabaseClient } from "@supabase/supabase-js";
import { graphemeLength, hasControlChars } from "@/lib/limits";
import { asHttpUrl, asMealType, asNumber, asRecord, asString, parseCookMethods, parseIngredients } from "@/lib/parse";
import {
  ALLERGIES,
  BIO_MAX,
  CITY_MAX,
  COOKING_INTERESTS,
  DISPLAY_NAME_MAX,
  DISPLAY_NAME_MIN,
  FOOD_PREFERENCES,
  type Allergy,
  type CookingInterest,
  type DietType,
  type FoodPreference,
  type CookMethod,
  type Ingredient,
  type MealType,
  type NutritionGoal,
  isAllergy,
  isCookingInterest,
  isDietType,
  isFoodPreference,
  isNutritionGoal,
} from "@/lib/types";
import { parseTrainingProfile, type TrainingProfileInput } from "@/lib/program";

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
  metodos_coccion: CookMethod[];
  tiempo_min: number;
  preparacion: string[];
  ingredientes: Ingredient[];
  imagen_url: string | null;
  enlace: string | null;
  created_at: string;
};

export type ProfileRow = {
  user_id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  ciudad: string | null;
  intereses: CookingInterest[];
};

export type NutritionRow = {
  user_id: string;
  objetivo: NutritionGoal;
  dieta: DietType;
  alergias: Allergy[];
  preferencias: FoodPreference[];
};

export type SocialProfileInput = {
  username: string;
  display_name: string;
  bio: string;
  ciudad: string;
  intereses: CookingInterest[];
};

export type NutritionInput = {
  objetivo: NutritionGoal;
  dieta: DietType;
  alergias: Allergy[];
  preferencias: FoodPreference[];
};

export const PROFILE_SELECT = "user_id, username, display_name, bio, ciudad, intereses";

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
    lower.includes("perfil_nutricion") ||
    lower.includes("perfil_entreno") ||
    lower.includes("display_name") ||
    lower.includes("votos_recetas") ||
    lower.includes("seguimientos") ||
    lower.includes("username_disponible") ||
    lower.includes("listar_recetas_comunidad") ||
    lower.includes("banco_ingredientes_comunidad") ||
    lower.includes("trabajos_ia")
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
        metodos_coccion: parseCookMethods(record.metodos_coccion),
        tiempo_min: Math.max(0, Math.round(asNumber(record.tiempo_min))),
        preparacion,
        ingredientes: parseIngredients(record.ingredientes),
        imagen_url: asHttpUrl(record.imagen_url),
        enlace: asHttpUrl(record.enlace),
        created_at: createdAt,
      },
    ];
  });
}

export function normalizeDisplayName(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

export function isDisplayName(value: string) {
  const name = normalizeDisplayName(value);
  if (hasControlChars(name)) return false;
  const length = graphemeLength(name);
  return length >= DISPLAY_NAME_MIN && length <= DISPLAY_NAME_MAX;
}

export function normalizeBio(value: string) {
  return value.trim().slice(0, BIO_MAX);
}

export function normalizeCity(value: string) {
  return value.trim().replace(/\s+/g, " ").slice(0, CITY_MAX);
}

export function isSafeProfileText(value: string, max: number) {
  if (hasControlChars(value)) return false;
  return graphemeLength(value) <= max;
}

function uniqueAllowed<T extends string>(
  value: unknown,
  allowed: readonly T[],
  guard: (item: string) => item is T,
): T[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<T>();
  for (const item of value) {
    if (typeof item === "string" && guard(item)) seen.add(item);
  }
  return allowed.filter((item) => seen.has(item));
}

export function parseInterests(value: unknown): CookingInterest[] {
  return uniqueAllowed(value, COOKING_INTERESTS, isCookingInterest);
}

export function parseAllergies(value: unknown): Allergy[] {
  return uniqueAllowed(value, ALLERGIES, isAllergy);
}

export function parsePreferences(value: unknown): FoodPreference[] {
  return uniqueAllowed(value, FOOD_PREFERENCES, isFoodPreference);
}

export function parseProfile(value: unknown): ProfileRow | null {
  const record = asRecord(value);
  if (!record) return null;
  const userId = asString(record.user_id);
  const username = normalizeUsername(asString(record.username));
  if (!userId || !isUsername(username)) return null;
  const displayName = normalizeDisplayName(asString(record.display_name));
  const bio = normalizeBio(asString(record.bio));
  const city = normalizeCity(asString(record.ciudad));
  return {
    user_id: userId,
    username,
    display_name: isDisplayName(displayName) ? displayName : null,
    bio: bio || null,
    ciudad: city || null,
    intereses: parseInterests(record.intereses),
  };
}

export function parseProfiles(value: unknown): ProfileRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const profile = parseProfile(item);
    return profile ? [profile] : [];
  });
}

export function parseNutrition(value: unknown): NutritionRow | null {
  const record = asRecord(value);
  if (!record) return null;
  const userId = asString(record.user_id);
  const goal = asString(record.objetivo);
  const diet = asString(record.dieta);
  if (!userId || !isNutritionGoal(goal) || !isDietType(diet)) return null;
  return {
    user_id: userId,
    objetivo: goal,
    dieta: diet,
    alergias: parseAllergies(record.alergias),
    preferencias: parsePreferences(record.preferencias),
  };
}

export function profileFromForm(formData: FormData): SocialProfileInput | null {
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const displayName = normalizeDisplayName(String(formData.get("display_name") ?? ""));
  const bio = normalizeBio(String(formData.get("bio") ?? ""));
  const city = normalizeCity(String(formData.get("ciudad") ?? ""));
  if (!isUsername(username) || !isDisplayName(displayName)) return null;
  if (!isSafeProfileText(bio, BIO_MAX) || !isSafeProfileText(city, CITY_MAX)) return null;
  return {
    username,
    display_name: displayName,
    bio,
    ciudad: city,
    intereses: parseInterests(formData.getAll("intereses").map(String)),
  };
}

export function nutritionFromForm(formData: FormData): NutritionInput | null {
  const goal = String(formData.get("objetivo") ?? "");
  const diet = String(formData.get("dieta") ?? "");
  if (!isNutritionGoal(goal) || !isDietType(diet)) return null;
  return {
    objetivo: goal,
    dieta: diet,
    alergias: parseAllergies(formData.getAll("alergias").map(String)),
    preferencias: parsePreferences(formData.getAll("preferencias").map(String)),
  };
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
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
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

export async function saveSocialProfile(
  supabase: SupabaseClient,
  userId: string,
  input: SocialProfileInput,
): Promise<SocialFailure | null> {
  const username = normalizeUsername(input.username);
  const displayName = normalizeDisplayName(input.display_name);
  const bio = normalizeBio(input.bio);
  const city = normalizeCity(input.ciudad);
  if (!isUsername(username) || !isDisplayName(displayName)) return "invalid";
  if (!isSafeProfileText(bio, BIO_MAX) || !isSafeProfileText(city, CITY_MAX)) return "invalid";
  const result = await supabase
    .from("perfiles")
    .update({
      username,
      display_name: displayName,
      bio: bio || null,
      ciudad: city || null,
      intereses: parseInterests(input.intereses),
    })
    .eq("user_id", userId);
  if (!result.error) return null;
  return failure(result.error.message, result.error.code);
}

export async function saveTrainingProfile(
  supabase: SupabaseClient,
  userId: string,
  input: TrainingProfileInput,
): Promise<SocialFailure | null> {
  const parsed = parseTrainingProfile({ ...input, user_id: userId });
  if (!parsed) return "invalid";
  const result = await supabase.from("perfil_entreno").upsert(
    {
      user_id: userId,
      peso_kg: parsed.peso_kg,
      altura_cm: parsed.altura_cm,
      edad: parsed.edad,
      sexo: parsed.sexo,
      dias_entreno: parsed.dias_entreno,
      lugar: parsed.lugar,
      equipo_casa: parsed.equipo_casa,
      musculos: parsed.musculos,
      estilo: parsed.estilo,
      tomas: parsed.tomas,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
  if (!result.error) return null;
  return failure(result.error.message, result.error.code);
}

export async function saveNutrition(
  supabase: SupabaseClient,
  userId: string,
  input: NutritionInput,
): Promise<SocialFailure | null> {
  if (!isNutritionGoal(input.objetivo) || !isDietType(input.dieta)) return "invalid";
  const result = await supabase.from("perfil_nutricion").upsert(
    {
      user_id: userId,
      objetivo: input.objetivo,
      dieta: input.dieta,
      alergias: parseAllergies(input.alergias),
      preferencias: parsePreferences(input.preferencias),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "user_id" },
  );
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
