"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CommunityRecipeCard, CommunityRecipeModal } from "@/components/CommunityPieces";
import {
  EmptyState,
  FilterChip,
  ListSkeleton,
  PageHeader,
  SectionLabel,
  buttonSecondary,
  errorText,
  inputClass,
} from "@/components/ui";
import { Link } from "@/i18n/navigation";
import {
  COMMUNITY_PAGE_SIZE,
  parseCommunityBank,
  parseFeedRecipes,
  type CommunityBankItem,
  type CommunityFeedRecipe,
} from "@/lib/community-feed";
import { formatNumber } from "@/lib/format";
import { DATA_EVENT } from "@/lib/events";
import { asRecord, asString } from "@/lib/parse";
import {
  collapseCommunityRecipes,
  missingSocial,
  parseProfiles,
  toggleVote,
  type CommunityRecipe,
  type ProfileRow,
  type SocialFailure,
} from "@/lib/social";
import { createClient } from "@/lib/supabase/client";
import { CATEGORIES, COOK_METHODS, MEAL_TYPES, type CookMethod, type MealType } from "@/lib/types";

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
  const [recipes, setRecipes] = useState<CommunityFeedRecipe[]>([]);
  const [ingredients, setIngredients] = useState<CommunityBankItem[]>([]);
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [votedIds, setVotedIds] = useState<string[]>([]);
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
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [votePending, setVotePending] = useState("");

  const loadSocial = useCallback(async (currentUser: string, authorIds: string[] = []) => {
    const supabase = createClient();
    const ids = [...new Set([currentUser, ...authorIds].filter(Boolean))];
    const [profileResult, followResult] = await Promise.all([
      ids.length > 0
        ? supabase.from("perfiles").select("user_id, username").in("user_id", ids)
        : Promise.resolve({ data: [], error: null }),
      currentUser
        ? supabase.from("seguimientos").select("followed_id").eq("follower_id", currentUser)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const socialMessage = profileResult.error?.message ?? followResult.error?.message ?? "";
    if (socialMessage) {
      setProfiles([]);
      setFollowing([]);
      setError(missingSocial(socialMessage) ? t("missingSocial") : common("error"));
      return [] as string[];
    }
    setProfiles((current) => {
      const next = new Map(current.map((profile) => [profile.user_id, profile]));
      for (const profile of parseProfiles(profileResult.data)) next.set(profile.user_id, profile);
      return [...next.values()];
    });
    const followed = Array.isArray(followResult.data)
      ? followResult.data.flatMap((row) => {
          const record = asRecord(row);
          const id = record ? asString(record.followed_id) : "";
          return id ? [id] : [];
        })
      : [];
    setFollowing(followed);
    return followed;
  }, [common, t]);

  const loadVotes = useCallback(async (currentUser: string, recipeIds: string[]) => {
    if (!currentUser || recipeIds.length === 0) {
      setVotedIds([]);
      return;
    }
    const supabase = createClient();
    const { data, error: voteError } = await supabase
      .from("votos_recetas")
      .select("receta_global_id")
      .eq("user_id", currentUser)
      .in("receta_global_id", recipeIds);
    if (voteError) {
      setVotedIds([]);
      setError(missingSocial(voteError.message) ? t("missingSocial") : common("error"));
      return;
    }
    setVotedIds(
      Array.isArray(data)
        ? data.flatMap((row) => {
            const record = asRecord(row);
            const id = record ? asString(record.receta_global_id) : "";
            return id ? [id] : [];
          })
        : [],
    );
  }, [common, t]);

  const loadRecipes = useCallback(
    async (offset: number, append: boolean, followed: string[]) => {
      const params = new URLSearchParams({
        offset: String(offset),
        sort,
        meal: filter,
        method: methodFilter,
        q: query.trim(),
      });
      if (scope === "following") params.set("following", followed.join(","));
      const response = await fetch(`/api/comunidad?${params.toString()}`);
      const payload: unknown = await response.json().catch(() => null);
      const record = asRecord(payload);
      if (!response.ok) {
        const message = asString(record?.error);
        setError(
          message.includes("metodos_coccion")
            ? recipesT("missingCookSchema")
            : message === "schema" || missingSocial(message)
              ? video("missingTable")
              : common("error"),
        );
        if (!append) setRecipes([]);
        setHasMore(false);
        return;
      }
      const page = parseFeedRecipes(record?.recipes);
      setRecipes((current) => (append ? [...current, ...page] : page));
      setHasMore(page.length >= COMMUNITY_PAGE_SIZE);
      return page;
    },
    [common, filter, methodFilter, query, recipesT, scope, sort, video],
  );

  const loadBank = useCallback(async () => {
    const params = new URLSearchParams({ panel: "ingredients", q: query.trim() });
    const response = await fetch(`/api/comunidad?${params.toString()}`);
    const payload: unknown = await response.json().catch(() => null);
    const record = asRecord(payload);
    if (!response.ok) {
      setIngredients([]);
      setError(asString(record?.error) === "schema" ? video("missingTable") : common("error"));
      return;
    }
    setIngredients(parseCommunityBank(record?.ingredients));
  }, [common, query, video]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    setProfiles([]);
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const currentUser = userData.user?.id ?? "";
    setUserId(currentUser);
    const followed = await loadSocial(currentUser);
    if (panel === "ingredients") {
      await loadBank();
    } else {
      const page = (await loadRecipes(0, false, followed)) ?? [];
      await Promise.all([
        loadVotes(
          currentUser,
          page.map((recipe) => recipe.id),
        ),
        loadSocial(
          currentUser,
          page.map((recipe) => recipe.user_id),
        ),
      ]);
    }
    setLoading(false);
  }, [loadBank, loadRecipes, loadSocial, loadVotes, panel]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load();
    }, query.trim() ? 250 : 0);
    window.addEventListener(DATA_EVENT, load);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(DATA_EVENT, load);
    };
  }, [load, query]);

  const names = useMemo(() => new Map(profiles.map((profile) => [profile.user_id, profile.username])), [profiles]);
  const myUsername = userId ? (names.get(userId) ?? "") : "";
  const voteTotals = useMemo(() => new Map(recipes.map((recipe) => [recipe.id, recipe.votos_total])), [recipes]);
  const voted = useMemo(() => new Set(votedIds), [votedIds]);
  const uniqueRecipes = useMemo(
    () => collapseCommunityRecipes(recipes, voteTotals) as CommunityFeedRecipe[],
    [recipes, voteTotals],
  );
  const visibleIngredients = useMemo(
    () => [...ingredients].sort((a, b) => a.nombre.localeCompare(b.nombre, locale)),
    [ingredients, locale],
  );

  function failureText(kind: SocialFailure) {
    if (kind === "invalid") return auth("invalidUsername");
    if (kind === "taken") return auth("usernameTaken");
    if (kind === "missing") return t("missingSocial");
    return common("error");
  }

  async function vote(recipe: CommunityRecipe) {
    if (!userId || !myUsername || votePending) return;
    const hadVote = voted.has(recipe.id);
    setVotePending(recipe.id);
    const result = await toggleVote(createClient(), userId, recipe.id, hadVote);
    setVotePending("");
    if (result) {
      setError(failureText(result));
      return;
    }
    setVotedIds((current) => (hadVote ? current.filter((id) => id !== recipe.id) : [...current, recipe.id]));
    setRecipes((current) =>
      current.map((item) =>
        item.id === recipe.id
          ? {
              ...item,
              votos_total: Math.max(0, item.votos_total + (hadVote ? -1 : 1)),
              votos_mes: Math.max(0, item.votos_mes + (hadVote ? -1 : 1)),
            }
          : item,
      ),
    );
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    const page = (await loadRecipes(recipes.length, true, following)) ?? [];
    if (userId && page.length > 0) {
      const supabase = createClient();
      const { data } = await supabase
        .from("votos_recetas")
        .select("receta_global_id")
        .eq("user_id", userId)
        .in(
          "receta_global_id",
          page.map((recipe) => recipe.id),
        );
      const extra = Array.isArray(data)
        ? data.flatMap((row) => {
            const record = asRecord(row);
            const id = record ? asString(record.receta_global_id) : "";
            return id ? [id] : [];
          })
        : [];
      setVotedIds((current) => [...new Set([...current, ...extra])]);
      await loadSocial(
        userId,
        page.map((recipe) => recipe.user_id),
      );
    }
    setLoadingMore(false);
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
          {loading ? <ListSkeleton columns label={common("loading")} /> : null}
          {!loading && uniqueRecipes.length === 0 ? (
            <EmptyState>
              {scope === "following"
                ? t("followingEmpty")
                : methodFilter !== "all"
                  ? t("emptyCook")
                  : t("empty")}
            </EmptyState>
          ) : null}
          <div className="grid gap-2 sm:grid-cols-2">
            {uniqueRecipes.map((recipe) => (
              <CommunityRecipeCard
                key={recipe.id}
                recipe={recipe}
                username={names.get(recipe.user_id) ?? null}
                voteCount={recipe.votos_total}
                voted={voted.has(recipe.id)}
                canVote={Boolean(myUsername)}
                pending={votePending === recipe.id}
                onOpen={() => setOpen(recipe)}
                onVote={() => void vote(recipe)}
              />
            ))}
          </div>
          {!loading && hasMore ? (
            <button
              type="button"
              className={`${buttonSecondary} mt-4 w-full`}
              disabled={loadingMore}
              onClick={() => void loadMore()}
            >
              {loadingMore ? common("loading") : t("loadMore")}
            </button>
          ) : null}
        </>
      ) : (
        <>
          {loading ? <ListSkeleton label={common("loading")} /> : null}
          {!loading && visibleIngredients.length === 0 ? <EmptyState>{t("ingredientsEmpty")}</EmptyState> : null}
          {!loading && visibleIngredients.length > 0 ? (
            <p className="mb-4 text-sm font-semibold text-muted">
              {t("ingredientSummary", { count: visibleIngredients.length })}
            </p>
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
          lines={open.ingredientes.map((ingredient) => ({
            name: ingredient.nombre,
            grams: ingredient.gramos_base,
          }))}
          voteCount={recipes.find((recipe) => recipe.id === open.id)?.votos_total ?? 0}
          voted={voted.has(open.id)}
          canVote={Boolean(myUsername)}
          pending={votePending === open.id}
          onVote={() => void vote(open)}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </div>
  );
}
