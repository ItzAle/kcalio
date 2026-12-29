import { asNumber, asRecord, asString } from "@/lib/parse";
import { parseCommunityRecipes, type CommunityRecipe } from "@/lib/social";
import { CATEGORIES, COOK_METHODS, MEAL_TYPES, type Category, type CookMethod, type MealType } from "@/lib/types";

export const COMMUNITY_PAGE_SIZE = 24;

export type CommunityFeedQuery = {
  offset: number;
  sort: "recent" | "month";
  meal: MealType | "all";
  method: CookMethod | "all";
  query: string;
  userIds: string[] | null;
};

export type CommunityFeedRecipe = CommunityRecipe & {
  votos_total: number;
  votos_mes: number;
};

export type CommunityBankItem = {
  key: string;
  nombre: string;
  categoria: Category;
  kcal: number;
};

function asMeal(value: string): MealType | "all" {
  return MEAL_TYPES.includes(value as MealType) ? (value as MealType) : "all";
}

function asMethod(value: string): CookMethod | "all" {
  return COOK_METHODS.includes(value as CookMethod) ? (value as CookMethod) : "all";
}

function asCategory(value: unknown): Category {
  return typeof value === "string" && CATEGORIES.includes(value as Category) ? (value as Category) : "otros";
}

export function parseCommunityFeedQuery(search: URLSearchParams): CommunityFeedQuery {
  const offset = Math.max(0, Math.round(Number(search.get("offset") ?? "0")) || 0);
  const sort = search.get("sort") === "month" ? "month" : "recent";
  const following = search.get("following");
  const userIds =
    following == null
      ? null
      : following
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 200);
  return {
    offset,
    sort,
    meal: asMeal(search.get("meal") ?? "all"),
    method: asMethod(search.get("method") ?? "all"),
    query: (search.get("q") ?? "").trim().slice(0, 80),
    userIds,
  };
}

export function parseFeedRecipes(value: unknown): CommunityFeedRecipe[] {
  const recipes = parseCommunityRecipes(value);
  if (!Array.isArray(value)) return [];
  const votes = new Map<string, { total: number; month: number }>();
  for (const item of value) {
    const record = asRecord(item);
    const id = record ? asString(record.id) : "";
    if (!id) continue;
    votes.set(id, {
      total: Math.max(0, Math.round(asNumber(record?.votos_total))),
      month: Math.max(0, Math.round(asNumber(record?.votos_mes))),
    });
  }
  return recipes.map((recipe) => ({
    ...recipe,
    votos_total: votes.get(recipe.id)?.total ?? 0,
    votos_mes: votes.get(recipe.id)?.month ?? 0,
  }));
}

export function parseCommunityBank(value: unknown): CommunityBankItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];
    const key = asString(record.clave);
    const nombre = asString(record.nombre);
    if (!key || !nombre) return [];
    return [
      {
        key,
        nombre,
        categoria: asCategory(record.categoria),
        kcal: Math.round(asNumber(record.kcal_100g)),
      },
    ];
  });
}
