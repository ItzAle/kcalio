"use client";

import { ThumbsUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CommunityRecipeModal } from "@/components/CommunityPieces";
import {
  EmptyState,
  Modal,
  buttonPrimary,
  buttonSecondary,
  errorText,
  inputClass,
  mutedText,
} from "@/components/ui";
import { formatNumber } from "@/lib/format";
import { Link, useRouter } from "@/i18n/navigation";
import { DATA_EVENT } from "@/lib/events";
import { asNumber, asRecord, asString } from "@/lib/parse";
import {
  indexVotes,
  isUsername,
  missingSocial,
  normalizeUsername,
  collapseCommunityRecipes,
  parseCommunityRecipes,
  parseProfiles,
  parseVotes,
  saveUsername,
  setFollow,
  toggleVote,
  type CommunityRecipe,
  type ProfileRow,
  type SocialFailure,
  type VoteRow,
} from "@/lib/social";
import { createClient } from "@/lib/supabase/client";

type IngredientLine = {
  id: string;
  receta_global_id: string | null;
  nombre: string;
  gramos: number | null;
};

function parseLines(value: unknown): IngredientLine[] {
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

export function PerfilView({ username = "", mine = false }: { username?: string; mine?: boolean }) {
  const t = useTranslations("profile");
  const community = useTranslations("community");
  const auth = useTranslations("auth");
  const common = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const requested = normalizeUsername(username);
  const validRequest = mine || isUsername(requested);
  const [profileId, setProfileId] = useState("");
  const [profileName, setProfileName] = useState("");
  const [recipes, setRecipes] = useState<CommunityRecipe[]>([]);
  const [lines, setLines] = useState<IngredientLine[]>([]);
  const [votes, setVotes] = useState<VoteRow[]>([]);
  const [followers, setFollowers] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [following, setFollowing] = useState(false);
  const [userId, setUserId] = useState("");
  const [myUsername, setMyUsername] = useState("");
  const [missing, setMissing] = useState(false);
  const [needsName, setNeedsName] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [editName, setEditName] = useState("");
  const [editing, setEditing] = useState(false);
  const [editPending, setEditPending] = useState(false);
  const [followPending, setFollowPending] = useState(false);
  const [votePending, setVotePending] = useState("");
  const [open, setOpen] = useState<CommunityRecipe | null>(null);
  const [people, setPeople] = useState<ProfileRow[]>([]);
  const [peopleKind, setPeopleKind] = useState<"followers" | "following" | null>(null);
  const [peopleLoading, setPeopleLoading] = useState(false);

  const load = useCallback(async () => {
    if (!validRequest) {
      setMissing(true);
      setNeedsName(false);
      setLoading(false);
      return;
    }
    const supabase = createClient();
    const { data: userData } = await supabase.auth.getUser();
    const currentUser = userData.user?.id ?? "";
    const profileQuery = mine
      ? supabase.from("perfiles").select("user_id, username").eq("user_id", currentUser).maybeSingle()
      : supabase.from("perfiles").select("user_id, username").eq("username", requested).maybeSingle();
    const mineQuery = mine
      ? Promise.resolve({ data: null, error: null })
      : currentUser
        ? supabase.from("perfiles").select("username").eq("user_id", currentUser).maybeSingle()
        : Promise.resolve({ data: null, error: null });
    const [profileResult, mineResult] = await Promise.all([profileQuery, mineQuery]);
    if (profileResult.error || mineResult.error) {
      const message = profileResult.error?.message ?? mineResult.error?.message ?? "";
      setError(missingSocial(message) ? community("missingSocial") : common("error"));
      setNeedsName(false);
      setLoading(false);
      return;
    }
    const profile = asRecord(profileResult.data);
    const foundId = profile ? asString(profile.user_id) : "";
    const foundName = profile ? normalizeUsername(asString(profile.username)) : "";
    if (!foundId || !isUsername(foundName)) {
      setUserId(currentUser);
      setNeedsName(mine);
      setMissing(!mine);
      setLoading(false);
      return;
    }
    const mineRecord = mine ? profile : asRecord(mineResult.data);
    const ownName = mineRecord ? normalizeUsername(asString(mineRecord.username)) : "";
    const [recipeResult, ingredientResult, voteResult, followerResult, followingResult, followResult] =
      await Promise.all([
        supabase.from("recetas_globales").select("*").eq("user_id", foundId).order("created_at", { ascending: false }),
        supabase.from("ingredientes_globales").select("id, receta_global_id, nombre, gramos").eq("user_id", foundId),
        supabase.from("votos_recetas").select("user_id, receta_global_id, created_at"),
        supabase.from("seguimientos").select("*", { count: "exact", head: true }).eq("followed_id", foundId),
        supabase.from("seguimientos").select("*", { count: "exact", head: true }).eq("follower_id", foundId),
        currentUser && currentUser !== foundId
          ? supabase
              .from("seguimientos")
              .select("followed_id")
              .eq("follower_id", currentUser)
              .eq("followed_id", foundId)
              .maybeSingle()
          : Promise.resolve({ data: null, error: null }),
      ]);
    const socialMessage =
      recipeResult.error?.message ??
      ingredientResult.error?.message ??
      voteResult.error?.message ??
      followerResult.error?.message ??
      followingResult.error?.message ??
      followResult.error?.message ??
      "";
    if (socialMessage) {
      setError(missingSocial(socialMessage) ? community("missingSocial") : common("error"));
      setLoading(false);
      return;
    }
    setUserId(currentUser);
    setMyUsername(isUsername(ownName) ? ownName : "");
    setProfileId(foundId);
    setProfileName(foundName);
    setEditName(foundName);
    setRecipes(parseCommunityRecipes(recipeResult.data));
    setLines(parseLines(ingredientResult.data));
    setVotes(parseVotes(voteResult.data));
    setFollowers(followerResult.count ?? 0);
    setFollowingCount(followingResult.count ?? 0);
    setFollowing(Boolean(asRecord(followResult.data)));
    setMissing(false);
    setNeedsName(false);
    setError("");
    setLoading(false);
  }, [common, community, mine, requested, validRequest]);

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

  const indexed = useMemo(() => indexVotes(votes, userId), [userId, votes]);
  const visibleRecipes = useMemo(
    () => collapseCommunityRecipes(recipes, indexed.total),
    [indexed.total, recipes],
  );
  const isSelf = Boolean(userId && profileId && userId === profileId);
  const canVote = Boolean(myUsername);
  const letter = (profileName || requested || "?").slice(0, 1).toLocaleUpperCase(locale);

  function failureText(kind: SocialFailure) {
    if (kind === "invalid") return auth("invalidUsername");
    if (kind === "taken") return auth("usernameTaken");
    if (kind === "missing") return community("missingSocial");
    return common("error");
  }

  async function saveName(event: React.FormEvent, mode: "insert" | "update") {
    event.preventDefault();
    if (!userId || editPending) return;
    const name = normalizeUsername(editName);
    if (!isUsername(name)) {
      setError(auth("invalidUsername"));
      return;
    }
    if (mode === "update" && name === profileName) {
      setEditing(false);
      return;
    }
    setEditPending(true);
    setError("");
    setNotice("");
    const result = await saveUsername(createClient(), userId, name, mode);
    setEditPending(false);
    if (result) {
      setError(failureText(result));
      return;
    }
    setNotice(t("saved"));
    setEditing(false);
    if (mode === "update" && !mine) {
      router.replace(`/comunidad/u/${name}`);
      return;
    }
    await load();
  }

  async function follow() {
    if (!userId || !myUsername || !profileId || isSelf || followPending) return;
    const next = !following;
    setFollowPending(true);
    setError("");
    const result = await setFollow(createClient(), userId, profileId, next);
    setFollowPending(false);
    if (result) {
      setError(failureText(result));
      return;
    }
    setFollowing(next);
    setFollowers((count) => Math.max(0, count + (next ? 1 : -1)));
  }

  async function vote(recipe: CommunityRecipe) {
    if (!userId || !canVote || votePending) return;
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

  async function openPeople(kind: "followers" | "following") {
    if (!profileId) return;
    setPeopleKind(kind);
    setPeople([]);
    setPeopleLoading(true);
    const supabase = createClient();
    const relation =
      kind === "followers"
        ? await supabase.from("seguimientos").select("follower_id").eq("followed_id", profileId)
        : await supabase.from("seguimientos").select("followed_id").eq("follower_id", profileId);
    if (relation.error) {
      setPeopleLoading(false);
      setError(missingSocial(relation.error.message) ? community("missingSocial") : common("error"));
      return;
    }
    const ids = (Array.isArray(relation.data) ? relation.data : []).flatMap((row) => {
      const record = asRecord(row);
      const id = record ? asString(kind === "followers" ? record.follower_id : record.followed_id) : "";
      return id ? [id] : [];
    });
    if (ids.length === 0) {
      setPeopleLoading(false);
      return;
    }
    const listed = await supabase.from("perfiles").select("user_id, username").in("user_id", ids);
    setPeopleLoading(false);
    if (listed.error) {
      setError(missingSocial(listed.error.message) ? community("missingSocial") : common("error"));
      return;
    }
    setPeople(parseProfiles(listed.data));
  }

  const openLines = open ? lines.filter((line) => line.receta_global_id === open.id) : [];

  if (!loading && missing) {
    return (
      <div>
        <p className="font-display text-4xl font-bold">@{requested || username}</p>
        <p className="mt-2 text-base text-muted">{t("subtitle")}</p>
        <div className="mt-6">
          <EmptyState>{t("notFound")}</EmptyState>
        </div>
      </div>
    );
  }

  if (!loading && needsName) {
    return (
      <div className="mx-auto max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="grid h-24 w-24 place-items-center rounded-full bg-lime font-display text-5xl font-bold text-lime-ink">
            ?
          </span>
          <h1 className="mt-4 font-display text-4xl font-bold">{t("setupTitle")}</h1>
          <p className="mt-2 text-base text-muted">{t("setupHint")}</p>
        </div>
        {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
        <form onSubmit={(event) => void saveName(event, "insert")} className="rounded-3xl border border-line bg-surface p-4 shadow-card">
          <label className="block text-base">
            <span className="mb-1.5 block text-sm font-semibold">{auth("username")}</span>
            <input
              className={inputClass}
              value={editName}
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9_]{3,20}"
              required
              autoComplete="username"
              onChange={(event) => setEditName(event.target.value)}
            />
            <span className="mt-1 block text-sm text-muted">{auth("usernameHint")}</span>
          </label>
          <button type="submit" className={`${buttonPrimary} mt-4 w-full`} disabled={editPending}>
            {editPending ? auth("pending") : community("claimSave")}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div>
      {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      {notice ? <p className="mb-4 text-sm font-semibold text-kcal">{notice}</p> : null}
      {loading ? <p className={mutedText}>{common("loading")}</p> : null}
      {!loading && profileId ? (
        <>
          <header className="flex items-center gap-4">
            <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-lime font-display text-4xl font-bold text-lime-ink sm:h-24 sm:w-24 sm:text-5xl">
              {letter}
            </span>
            <div className="grid min-w-0 flex-1 grid-cols-3 text-center">
              <div>
                <span className="block font-display text-2xl font-bold leading-none">
                  {formatNumber(visibleRecipes.length, locale)}
                </span>
                <span className="mt-1 block text-xs font-semibold text-muted">{t("statRecipes")}</span>
              </div>
              <button type="button" className="min-w-0" onClick={() => void openPeople("followers")}>
                <span className="block font-display text-2xl font-bold leading-none">
                  {formatNumber(followers, locale)}
                </span>
                <span className="mt-1 block text-xs font-semibold text-muted">{t("statFollowers")}</span>
              </button>
              <button type="button" className="min-w-0" onClick={() => void openPeople("following")}>
                <span className="block font-display text-2xl font-bold leading-none">
                  {formatNumber(followingCount, locale)}
                </span>
                <span className="mt-1 block text-xs font-semibold text-muted">{t("statFollowing")}</span>
              </button>
            </div>
          </header>
          <h1 className="mt-4 font-display text-3xl font-bold leading-none">@{profileName}</h1>
          <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
          <div className="mt-4">
            {isSelf ? (
              <button type="button" className={`${buttonSecondary} w-full sm:w-auto`} onClick={() => setEditing((value) => !value)}>
                {t("editProfile")}
              </button>
            ) : canVote ? (
              <button
                type="button"
                className={`${following ? buttonSecondary : buttonPrimary} w-full sm:w-auto`}
                disabled={followPending}
                onClick={() => void follow()}
              >
                {followPending ? auth("pending") : following ? t("unfollow") : t("follow")}
              </button>
            ) : (
              <p className={mutedText}>
                {community("needUsername")}{" "}
                <Link href="/perfil" className="font-semibold text-ink">
                  {community("yourProfile")}
                </Link>
              </p>
            )}
          </div>
          {isSelf && editing ? (
            <form onSubmit={(event) => void saveName(event, "update")} className="mt-4 max-w-md">
              <label className="block text-base">
                <span className="mb-1.5 block text-sm font-semibold">{auth("username")}</span>
                <input
                  className={inputClass}
                  value={editName}
                  minLength={3}
                  maxLength={20}
                  pattern="[A-Za-z0-9_]{3,20}"
                  required
                  onChange={(event) => setEditName(event.target.value)}
                />
                <span className="mt-1 block text-sm text-muted">{auth("usernameHint")}</span>
              </label>
              <button type="submit" className={`${buttonPrimary} mt-3`} disabled={editPending}>
                {editPending ? auth("pending") : t("editUsername")}
              </button>
            </form>
          ) : null}
          <h2 className="mt-8 font-display text-2xl font-bold">{t("statRecipes")}</h2>
          {visibleRecipes.length === 0 ? (
            <div className="mt-3">
              <EmptyState>{t("empty")}</EmptyState>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-1 sm:grid-cols-4 lg:grid-cols-6">
              {visibleRecipes.map((recipe) => {
                const voted = indexed.voted.has(recipe.id);
                const count = indexed.total.get(recipe.id) ?? 0;
                return (
                  <div key={recipe.id} className="relative aspect-square overflow-hidden rounded-2xl bg-surface">
                    <button type="button" className="absolute inset-0 text-left" onClick={() => setOpen(recipe)}>
                      {recipe.imagen_url ? (
                        <img src={recipe.imagen_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="grid h-full w-full place-items-center bg-background font-display text-4xl font-bold text-lime">
                          {recipe.nombre.slice(0, 1).toLocaleUpperCase(locale)}
                        </span>
                      )}
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-2 pt-8 text-sm font-semibold text-white">
                        <span className="line-clamp-2">{recipe.nombre}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className={`absolute right-1.5 top-1.5 z-10 inline-flex h-8 items-center gap-1 rounded-xl px-2 text-xs font-semibold ${
                        voted ? "bg-lime text-lime-ink" : "bg-black/70 text-white"
                      }`}
                      aria-pressed={voted}
                      aria-label={voted ? community("unvote") : community("vote")}
                      title={canVote ? (voted ? community("unvote") : community("vote")) : community("needUsername")}
                      disabled={!canVote || votePending === recipe.id}
                      onClick={() => void vote(recipe)}
                    >
                      <ThumbsUp className={`h-3.5 w-3.5 ${voted ? "fill-current" : ""}`} aria-hidden />
                      {formatNumber(count, locale)}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : null}
      {open ? (
        <CommunityRecipeModal
          recipe={open}
          username={profileName || null}
          lines={
            openLines.length > 0
              ? openLines.map((line) => ({ name: line.nombre, grams: line.gramos }))
              : open.ingredientes.map((ingredient) => ({
                  name: ingredient.nombre,
                  grams: ingredient.gramos_base,
                }))
          }
          voteCount={indexed.total.get(open.id) ?? 0}
          voted={indexed.voted.has(open.id)}
          canVote={canVote}
          pending={votePending === open.id}
          onVote={() => void vote(open)}
          onClose={() => setOpen(null)}
        />
      ) : null}
      {peopleKind ? (
        <Modal title={peopleKind === "followers" ? t("followersTitle") : t("followingTitle")} onClose={() => setPeopleKind(null)}>
          {peopleLoading ? <p className={mutedText}>{common("loading")}</p> : null}
          {!peopleLoading && people.length === 0 ? <EmptyState>{t("peopleEmpty")}</EmptyState> : null}
          {people.length > 0 ? (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {people.map((person) => (
                <li key={person.user_id}>
                  <Link
                    href={person.username === myUsername ? "/perfil" : `/comunidad/u/${person.username}`}
                    className="flex items-center gap-3 px-3 py-3"
                    onClick={() => setPeopleKind(null)}
                  >
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-lime font-display text-xl font-bold text-lime-ink">
                      {person.username.slice(0, 1).toLocaleUpperCase(locale)}
                    </span>
                    <span className="font-semibold">@{person.username}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </Modal>
      ) : null}
    </div>
  );
}
