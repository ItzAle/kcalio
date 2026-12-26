"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CommunityRecipeCard, CommunityRecipeModal } from "@/components/CommunityPieces";
import {
  EmptyState,
  FilterChip,
  PageHeader,
  SectionLabel,
  errorText,
  inputClass,
  mutedText,
} from "@/components/ui";
import { Link } from "@/i18n/navigation";
import { formatNumber } from "@/lib/format";
import { DATA_EVENT } from "@/lib/events";
import { asNumber, asRecord, asString } from "@/lib/parse";
import {
  collapseCommunityRecipes,
  indexVotes,
  missingSocial,
  parseCommunityRecipes,
  parseProfiles,
  parseVotes,
  toggleVote,
  type CommunityRecipe,
  type ProfileRow,
  type SocialFailure,
  type VoteRow,
} from "@/lib/social";
import { createClient } from "@/lib/supabase/client";
import { CATEGORIES, COOK_METHODS, MEAL_TYPES, type Category, type CookMethod, type MealType } from "@/lib/types";

type GlobalIngredient = {
  id: string;
  receta_global_id: string | null;
  nombre: string;
  origen: "receta" | "compra";
  categoria: Category | null;
  gramos: number | null;
  kcal_100g: number;
  proteinas_100g: number;
  hidratos_100g: number;
  grasas_100g: number;
};

type BankIngredient = {
  key: string;
  nombre: string;
  categoria: Category;
  kcal: number;
};

function asCategory(value: unknown): Category | null {
  return typeof value === "string" && CATEGORIES.includes(value as Category) ? (value as Category) : null;
}

function ingredientKey(nombre: string) {
  return nombre.trim().toLowerCase().replace(/\s+/g, " ");
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const value = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Math.round(value);
}

function bankIngredients(ingredients: GlobalIngredient[]): BankIngredient[] {
  const groups = new Map<
    string,
    { nombre: string; names: Map<string, number>; categoria: Category | null; kcal: number[] }
  >();
  for (const ingredient of ingredients) {
    const key = ingredientKey(ingredient.nombre);
    if (!key) continue;
    const label = ingredient.nombre.trim();
    const current = groups.get(key);
    if (!current) {
      groups.set(key, {
        nombre: label,
        names: new Map([[label, 1]]),
        categoria: ingredient.categoria,
        kcal: [ingredient.kcal_100g],
      });
      continue;
    }
    current.names.set(label, (current.names.get(label) ?? 0) + 1);
    current.kcal.push(ingredient.kcal_100g);
    if (!current.categoria && ingredient.categoria) current.categoria = ingredient.categoria;
  }
  return [...groups.entries()].map(([key, group]) => {
    let nombre = group.nombre;
    let best = 0;
    for (const [label, count] of group.names) {
      const titled = label[0] === label[0]?.toLocaleUpperCase();
      const currentTitled = nombre[0] === nombre[0]?.toLocaleUpperCase();
      if (count > best || (count === best && titled && !currentTitled)) {
        nombre = label;
        best = count;
      }
    }
    return {
      key,
      nombre,
      categoria: group.categoria ?? "otros",
      kcal: median(group.kcal),
    };
  });
}

function parseGlobalIngredients(value: unknown): GlobalIngredient[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const record = asRecord(item);
    if (!record) return [];
    const id = asString(record.id);
    const nombre = asString(record.nombre);
    if (!id || !nombre) return [];
    const recetaId = asString(record.receta_global_id);
    const gramos = record.gramos == null ? null : asNumber(record.gramos);
    return [
      {
        id,
        receta_global_id: recetaId || null,
        nombre,
        origen: record.origen === "compra" ? "compra" : "receta",
        categoria: asCategory(record.categoria),
        gramos,
        kcal_100g: asNumber(record.kcal_100g),
        proteinas_100g: asNumber(record.proteinas_100g),
        hidratos_100g: asNumber(record.hidratos_100g),
        grasas_100g: asNumber(record.grasas_100g),
      },
    ];
  });
}

export function ComunidadView() {
  const t = useTranslations("community");
  const common = useTranslations("common");
  const auth = useTranslations("auth");
  const meals = useTranslations("meals");
  const cookMethods = useTranslations("cookMethods");
  const recipesT = useTranslations("recipes");
  const categories = useTranslations("categories");
  const video = useTranslations("video");
  const locale = useLocale();
  const [recipes, setRecipes] = useState<CommunityRecipe[]>([]);
  const [ingredients, setIngredients] = useState<GlobalIngredient[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [votes, setVotes] = useState<VoteRow[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [userId, setUserId] = useState("");
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<"recipes" | "ingredients">("recipes");
  const [filter, setFilter] = useState<MealType | "all">("all");
  const [methodFilter, setMethodFilter] = useState<CookMethod | "all">("all");
  const [sort, setSort] = useState<"recent" | "month">("recent");
  const [scope, setScope] = useState<"all" | "following">("all");
  const [open, setOpen] = useState<CommunityRecipe | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [votePending, setVotePending] = useState("");

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const currentUser = userData.user?.id ?? "";
    const [recipeResult, ingredientResult, profileResult, voteResult, followResult] = await Promise.all([
      supabase.from("recetas_globales").select("*").order("created_at", { ascending: false }),
      supabase.from("ingredientes_globales").select("*").order("nombre"),
      supabase.from("perfiles").select("user_id, username"),
      supabase.from("votos_recetas").select("user_id, receta_global_id, created_at"),
      currentUser
        ? supabase.from("seguimientos").select("followed_id").eq("follower_id", currentUser)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (recipeResult.error || ingredientResult.error) {
      const message = recipeResult.error?.message ?? ingredientResult.error?.message ?? "";
      setError(
        message.includes("metodos_coccion")
          ? recipesT("missingCookSchema")
          : message.includes("recetas_globales") || message.includes("ingredientes_globales")
            ? video("missingTable")
            : common("error"),
      );
      setLoading(false);
      return;
    }
    setRecipes(parseCommunityRecipes(recipeResult.data));
    setIngredients(parseGlobalIngredients(ingredientResult.data));
    setUserId(currentUser);
    const socialMessage = profileResult.error?.message ?? voteResult.error?.message ?? followResult.error?.message ?? "";
    if (socialMessage) {
      setProfiles([]);
      setVotes([]);
      setFollowing([]);
      setError(missingSocial(socialMessage) ? t("missingSocial") : common("error"));
    } else {
      setProfiles(parseProfiles(profileResult.data));
      setVotes(parseVotes(voteResult.data));
      const followed = Array.isArray(followResult.data)
        ? followResult.data.flatMap((row) => {
            const record = asRecord(row);
            const id = record ? asString(record.followed_id) : "";
            return id ? [id] : [];
          })
        : [];
      setFollowing(followed);
      setError("");
    }
    setLoading(false);
  }, [common, recipesT, t, video]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, 0);
    window.addEventListener(DATA_EVENT, load);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_EVENT, load);
    };
  }, [load]);

  const names = useMemo(() => new Map(profiles.map((profile) => [profile.user_id, profile.username])), [profiles]);
  const myUsername = userId ? (names.get(userId) ?? "") : "";
  const indexed = useMemo(() => indexVotes(votes, userId), [userId, votes]);
  const followed = useMemo(() => new Set(following), [following]);
  const needle = query.trim().toLowerCase();
  const uniqueRecipes = useMemo(
    () => collapseCommunityRecipes(recipes, indexed.total),
    [indexed.total, recipes],
  );
  const visibleRecipes = uniqueRecipes
    .filter((recipe) => {
      const matchesMeal = filter === "all" || recipe.tipo_comida === filter;
      const matchesMethod = methodFilter === "all" || recipe.metodos_coccion.includes(methodFilter);
      const matchesQuery =
        !needle ||
        recipe.nombre.toLowerCase().includes(needle) ||
        recipe.ingredientes.some((ingredient) => ingredient.nombre.toLowerCase().includes(needle));
      const matchesScope = scope === "all" || followed.has(recipe.user_id);
      return matchesMeal && matchesMethod && matchesQuery && matchesScope;
    })
    .sort((a, b) => {
      if (sort === "month") {
        const diff = (indexed.month.get(b.id) ?? 0) - (indexed.month.get(a.id) ?? 0);
        if (diff !== 0) return diff;
      }
      return b.created_at.localeCompare(a.created_at);
    });
  const visibleIngredients = useMemo(() => {
    const bank = bankIngredients(ingredients).filter(
      (ingredient) => !needle || ingredient.nombre.toLowerCase().includes(needle),
    );
    return bank.sort((a, b) => a.nombre.localeCompare(b.nombre, locale));
  }, [ingredients, locale, needle]);
  const openIngredients = open
    ? ingredients.filter((ingredient) => ingredient.receta_global_id === open.id)
    : [];

  function failureText(kind: SocialFailure) {
    if (kind === "invalid") return auth("invalidUsername");
    if (kind === "taken") return auth("usernameTaken");
    if (kind === "missing") return t("missingSocial");
    return common("error");
  }

  async function vote(recipe: CommunityRecipe) {
    if (!userId || !myUsername || votePending) return;
    const hadVote = indexed.voted.has(recipe.id);
    setVotePending(recipe.id);
    const result = await toggleVote(createClient(), userId, recipe.id, hadVote);
    setVotePending("");
    if (result) {
      setError(failureText(result));
      return;
    }
    setVotes((current) =>
      hadVote
        ? current.filter((item) => !(item.user_id === userId && item.receta_global_id === recipe.id))
        : [...current, { user_id: userId, receta_global_id: recipe.id, created_at: new Date().toISOString() }],
    );
  }

  return (
    <div>
      <PageHeader
        title={t("title")}
        subtitle={t("subtitle")}
        action={
          <Link href="/perfil" className="text-base font-semibold text-ink">
            {t("yourProfile")}
          </Link>
        }
      />
      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      {!loading && userId && !myUsername ? (
        <p className="mb-4 rounded-2xl border border-line bg-surface px-4 py-3 text-base shadow-card">
          {t("claimHint")}{" "}
          <Link href="/perfil" className="font-semibold text-ink">
            {t("yourProfile")}
          </Link>
        </p>
      ) : null}
      <div className="mb-4 grid grid-cols-2 gap-2">
        <FilterChip
          active={panel === "recipes"}
          label={t("tabRecipes")}
          onClick={() => setPanel("recipes")}
          className="w-full"
        />
        <FilterChip
          active={panel === "ingredients"}
          label={t("tabIngredients")}
          onClick={() => setPanel("ingredients")}
          className="w-full"
        />
      </div>
      <input
        className={`${inputClass} mb-4`}
        value={query}
        placeholder={panel === "recipes" ? t("searchPlaceholder") : t("searchIngredients")}
        aria-label={common("search")}
        onChange={(event) => setQuery(event.target.value)}
      />
      {panel === "recipes" ? (
        <>
          <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
            <FilterChip active={sort === "recent"} label={t("sortRecent")} onClick={() => setSort("recent")} />
            <FilterChip active={sort === "month"} label={t("sortMonth")} onClick={() => setSort("month")} />
            <FilterChip active={scope === "all"} label={t("scopeAll")} onClick={() => setScope("all")} />
            <FilterChip
              active={scope === "following"}
              label={t("scopeFollowing")}
              onClick={() => setScope("following")}
            />
          </div>
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            <FilterChip active={filter === "all"} label={common("all")} onClick={() => setFilter("all")} />
            {MEAL_TYPES.map((meal) => (
              <FilterChip key={meal} active={filter === meal} label={meals(meal)} onClick={() => setFilter(meal)} />
            ))}
          </div>
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            <FilterChip
              active={methodFilter === "all"}
              label={common("all")}
              onClick={() => setMethodFilter("all")}
            />
            {COOK_METHODS.map((method) => (
              <FilterChip
                key={method}
                active={methodFilter === method}
                label={cookMethods(method)}
                onClick={() => setMethodFilter(method)}
              />
            ))}
          </div>
          {loading ? <p className={mutedText}>{common("loading")}</p> : null}
          {!loading && visibleRecipes.length === 0 ? (
            <EmptyState>
              {scope === "following"
                ? t("followingEmpty")
                : methodFilter !== "all"
                  ? t("emptyCook")
                  : t("empty")}
            </EmptyState>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            {visibleRecipes.map((recipe) => (
              <CommunityRecipeCard
                key={recipe.id}
                recipe={recipe}
                username={names.get(recipe.user_id) ?? null}
                voteCount={indexed.total.get(recipe.id) ?? 0}
                voted={indexed.voted.has(recipe.id)}
                canVote={Boolean(myUsername)}
                pending={votePending === recipe.id}
                onOpen={() => setOpen(recipe)}
                onVote={() => void vote(recipe)}
              />
            ))}
          </div>
        </>
      ) : (
        <>
          {loading ? <p className={mutedText}>{common("loading")}</p> : null}
          {!loading && visibleIngredients.length === 0 ? <EmptyState>{t("ingredientsEmpty")}</EmptyState> : null}
          {!loading && visibleIngredients.length > 0 ? (
            <div className="mb-4">
              <p className="text-sm font-semibold text-muted">
                {t("ingredientSummary", { count: visibleIngredients.length })}
              </p>
              <p className="mt-1 text-sm text-muted">{t("ingredientHint")}</p>
            </div>
          ) : null}
          <div className="space-y-5">
            {CATEGORIES.flatMap((group) => {
              const items = visibleIngredients.filter((ingredient) => ingredient.categoria === group);
              if (items.length === 0) return [];
              const labeled = visibleIngredients.some((ingredient) => ingredient.categoria !== group);
              return [
                <section key={group}>
                  {labeled ? <SectionLabel>{categories(group)}</SectionLabel> : null}
                  <ul className={`${labeled ? "mt-2 " : ""}flex flex-wrap gap-2`}>
                    {items.map((ingredient) => {
                      const kcal = formatNumber(ingredient.kcal, locale, 0);
                      const nombre =
                        ingredient.nombre.charAt(0).toLocaleUpperCase(locale) + ingredient.nombre.slice(1);
                      return (
                        <li key={ingredient.key}>
                          <span className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface py-1.5 pl-3 pr-1.5 shadow-card">
                            <span className="min-w-0 break-words font-semibold">{nombre}</span>
                            <span className="shrink-0 rounded-xl bg-background px-2 py-1 text-sm font-bold leading-tight text-kcal">
                              {kcal}
                              <span className="ml-1 font-semibold text-muted">{common("kcalPer100")}</span>
                            </span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>,
              ];
            })}
          </div>
        </>
      )}
      {open ? (
        <CommunityRecipeModal
          recipe={open}
          username={names.get(open.user_id) ?? null}
          lines={
            openIngredients.length > 0
              ? openIngredients.map((ingredient) => ({
                  name: ingredient.nombre,
                  grams: ingredient.gramos,
                }))
              : open.ingredientes.map((ingredient) => ({
                  name: ingredient.nombre,
                  grams: ingredient.gramos_base,
                }))
          }
          voteCount={indexed.total.get(open.id) ?? 0}
          voted={indexed.voted.has(open.id)}
          canVote={Boolean(myUsername)}
          pending={votePending === open.id}
          onVote={() => void vote(open)}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}
