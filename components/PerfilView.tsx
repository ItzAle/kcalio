"use client";

import { ChevronRight, MapPin, Pencil, ThumbsUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CommunityRecipeModal } from "@/components/CommunityPieces";
import { DeleteAccountForm } from "@/components/DeleteAccountForm";
import {
  CardGridSkeleton,
  EmptyState,
  Field,
  ListSkeleton,
  FilterChip,
  Modal,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  errorText,
  eyebrowClass,
  formatCookMethods,
  inputClass,
  mutedText,
} from "@/components/ui";
import { formatNumber } from "@/lib/format";
import { Link, useRouter } from "@/i18n/navigation";
import { DATA_EVENT } from "@/lib/events";
import { asNumber, asRecord, asString } from "@/lib/parse";
import {
  PROFILE_SELECT,
  indexVotes,
  isDisplayName,
  isUsername,
  missingSocial,
  normalizeBio,
  normalizeCity,
  normalizeDisplayName,
  normalizeUsername,
  collapseCommunityRecipes,
  parseCommunityRecipes,
  parseInterests,
  parseNutrition,
  parseProfile,
  parseProfiles,
  parseVotes,
  saveNutrition,
  saveTrainingProfile,
  saveSocialProfile,
  saveUsername,
  setFollow,
  toggleVote,
  type CommunityRecipe,
  type NutritionRow,
  type ProfileRow,
  type SocialFailure,
  type VoteRow,
} from "@/lib/social";
import { parseTrainingProfile, type TrainingProfile } from "@/lib/program";
import { createClient } from "@/lib/supabase/client";
import {
  ALLERGIES,
  BIO_MAX,
  BODY_SEXES,
  CITY_MAX,
  COOKING_INTERESTS,
  DIET_TYPES,
  DISPLAY_NAME_MAX,
  FOOD_PREFERENCES,
  NUTRITION_GOALS,
  TRAINING_DAYS,
  TRAINING_PLACES,
  TRAINING_STYLES,
  type Allergy,
  type BodySex,
  type CookingInterest,
  type DietType,
  type FoodPreference,
  type NutritionGoal,
  type TrainingDays,
  type TrainingPlace,
  type TrainingStyle,
} from "@/lib/types";

const textareaClass =
  "min-h-24 w-full rounded-2xl border border-line bg-background px-3 py-3 text-base text-ink outline-none transition focus:border-lime focus:ring-2 focus:ring-lime/40";

function toggleValue<T extends string>(list: T[], value: T) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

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
  const meals = useTranslations("meals");
  const cookMethods = useTranslations("cookMethods");
  const locale = useLocale();
  const router = useRouter();
  const requested = normalizeUsername(username);
  const validRequest = mine || isUsername(requested);
  const [profileId, setProfileId] = useState("");
  const [profileName, setProfileName] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [interests, setInterests] = useState<CookingInterest[]>([]);
  const [nutrition, setNutrition] = useState<NutritionRow | null>(null);
  const [training, setTraining] = useState<TrainingProfile | null>(null);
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
  const [editDisplayName, setEditDisplayName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editInterests, setEditInterests] = useState<CookingInterest[]>([]);
  const [editGoal, setEditGoal] = useState<NutritionGoal | "">("");
  const [editDiet, setEditDiet] = useState<DietType | "">("");
  const [editAllergies, setEditAllergies] = useState<Allergy[]>([]);
  const [editPreferences, setEditPreferences] = useState<FoodPreference[]>([]);
  const [editPeso, setEditPeso] = useState("");
  const [editAltura, setEditAltura] = useState("");
  const [editEdad, setEditEdad] = useState("");
  const [editSexo, setEditSexo] = useState<BodySex | "">("");
  const [editDias, setEditDias] = useState<TrainingDays>(3);
  const [editLugar, setEditLugar] = useState<TrainingPlace>("gimnasio");
  const [editEstilo, setEditEstilo] = useState<TrainingStyle>("mixto");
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
      ? supabase.from("perfiles").select(PROFILE_SELECT).eq("user_id", currentUser).maybeSingle()
      : supabase.from("perfiles").select(PROFILE_SELECT).eq("username", requested).maybeSingle();
    const mineQuery = mine
      ? Promise.resolve({ data: null, error: null })
      : currentUser
        ? supabase.from("perfiles").select("username").eq("user_id", currentUser).maybeSingle()
        : Promise.resolve({ data: null, error: null });
    const nutritionQuery =
      mine && currentUser
        ? supabase.from("perfil_nutricion").select("user_id, objetivo, dieta, alergias, preferencias").eq("user_id", currentUser).maybeSingle()
        : Promise.resolve({ data: null, error: null });
    const trainingQuery =
      mine && currentUser
        ? supabase.from("perfil_entreno").select("*").eq("user_id", currentUser).maybeSingle()
        : Promise.resolve({ data: null, error: null });
    const [profileResult, mineResult, nutritionResult, trainingResult] = await Promise.all([
      profileQuery,
      mineQuery,
      nutritionQuery,
      trainingQuery,
    ]);
    if (profileResult.error || mineResult.error || nutritionResult.error) {
      const message =
        profileResult.error?.message ?? mineResult.error?.message ?? nutritionResult.error?.message ?? "";
      setError(missingSocial(message) ? community("missingSocial") : common("error"));
      setNeedsName(false);
      setLoading(false);
      return;
    }
    const profile = parseProfile(profileResult.data);
    const foundId = profile?.user_id ?? "";
    const foundName = profile?.username ?? "";
    if (!foundId || !isUsername(foundName) || !profile) {
      setUserId(currentUser);
      setNeedsName(mine);
      setMissing(!mine);
      setLoading(false);
      return;
    }
    const mineRecord = mine ? profile : asRecord(mineResult.data);
    const ownName = mineRecord ? normalizeUsername(asString(mineRecord.username)) : "";
    let recipeRows: unknown = [];
    let ingredientRows: unknown = [];
    let followerCount = 0;
    let followingCount = 0;
    let cachedOk = false;
    if (!mine) {
      const cachedResponse = await fetch(`/api/perfil-publico?u=${encodeURIComponent(foundName)}`);
      const cachedPayload: unknown = await cachedResponse.json().catch(() => null);
      const cached = asRecord(cachedPayload);
      if (cachedResponse.ok && cached) {
        recipeRows = cached.recipes;
        ingredientRows = cached.ingredients;
        followerCount = asNumber(cached.followers);
        followingCount = asNumber(cached.following);
        cachedOk = Array.isArray(recipeRows) && Array.isArray(ingredientRows);
      }
    }
    const [recipeResult, ingredientResult, followerResult, followingResult, followResult] = await Promise.all([
      mine || !cachedOk
        ? supabase.from("recetas_globales").select("*").eq("user_id", foundId).order("created_at", { ascending: false })
        : Promise.resolve({ data: recipeRows, error: null }),
      mine || !cachedOk
        ? supabase.from("ingredientes_globales").select("id, receta_global_id, nombre, gramos").eq("user_id", foundId)
        : Promise.resolve({ data: ingredientRows, error: null }),
      mine || !cachedOk
        ? supabase.from("seguimientos").select("*", { count: "exact", head: true }).eq("followed_id", foundId)
        : Promise.resolve({ count: followerCount, error: null }),
      mine || !cachedOk
        ? supabase.from("seguimientos").select("*", { count: "exact", head: true }).eq("follower_id", foundId)
        : Promise.resolve({ count: followingCount, error: null }),
      currentUser && currentUser !== foundId
        ? supabase
            .from("seguimientos")
            .select("followed_id")
            .eq("follower_id", currentUser)
            .eq("followed_id", foundId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
    ]);
    const recipeIds = parseCommunityRecipes(recipeResult.data).map((recipe) => recipe.id);
    const voteResult =
      recipeIds.length === 0
        ? { data: [], error: null }
        : await supabase
            .from("votos_recetas")
            .select("user_id, receta_global_id, created_at")
            .in("receta_global_id", recipeIds);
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
    const nutritionRow = mine ? parseNutrition(nutritionResult.data) : null;
    const trainingRow = mine && !trainingResult.error ? parseTrainingProfile(trainingResult.data) : null;
    setUserId(currentUser);
    setMyUsername(isUsername(ownName) ? ownName : "");
    setProfileId(foundId);
    setProfileName(foundName);
    setDisplayName(profile.display_name ?? "");
    setBio(profile.bio ?? "");
    setCity(profile.ciudad ?? "");
    setInterests(profile.intereses);
    setNutrition(nutritionRow);
    setTraining(trainingRow);
    setEditName(foundName);
    setEditDisplayName(profile.display_name ?? "");
    setEditBio(profile.bio ?? "");
    setEditCity(profile.ciudad ?? "");
    setEditInterests(profile.intereses);
    setEditGoal(nutritionRow?.objetivo ?? "");
    setEditDiet(nutritionRow?.dieta ?? "");
    setEditAllergies(nutritionRow?.alergias ?? []);
    setEditPreferences(nutritionRow?.preferencias ?? []);
    setEditPeso(trainingRow ? String(trainingRow.peso_kg) : "");
    setEditAltura(trainingRow ? String(trainingRow.altura_cm) : "");
    setEditEdad(trainingRow ? String(trainingRow.edad) : "");
    setEditSexo(trainingRow?.sexo ?? "");
    setEditDias(trainingRow?.dias_entreno ?? 3);
    setEditLugar(trainingRow?.lugar ?? "gimnasio");
    setEditEstilo(trainingRow?.estilo ?? "mixto");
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
  const letter = (displayName || profileName || requested || "?").slice(0, 1).toLocaleUpperCase(locale);

  function resetEditFields() {
    setEditName(profileName);
    setEditDisplayName(displayName);
    setEditBio(bio);
    setEditCity(city);
    setEditInterests(interests);
    setEditGoal(nutrition?.objetivo ?? "");
    setEditDiet(nutrition?.dieta ?? "");
    setEditAllergies(nutrition?.alergias ?? []);
    setEditPreferences(nutrition?.preferencias ?? []);
    setEditPeso(training ? String(training.peso_kg) : "");
    setEditAltura(training ? String(training.altura_cm) : "");
    setEditEdad(training ? String(training.edad) : "");
    setEditSexo(training?.sexo ?? "");
    setEditDias(training?.dias_entreno ?? 3);
    setEditLugar(training?.lugar ?? "gimnasio");
    setEditEstilo(training?.estilo ?? "mixto");
  }

  function openEditor() {
    resetEditFields();
    setError("");
    setNotice("");
    setEditing(true);
  }

  function closeEditor() {
    if (editPending) return;
    resetEditFields();
    setEditing(false);
  }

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
    if (mode === "insert") {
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
      await load();
      return;
    }
    const nextDisplay = normalizeDisplayName(editDisplayName);
    if (!nextDisplay) {
      setError(auth("missingDisplayName"));
      return;
    }
    if (!isDisplayName(nextDisplay)) {
      setError(auth("invalidDisplayName"));
      return;
    }
    if (mine && ((editGoal && !editDiet) || (!editGoal && editDiet))) {
      setError(auth("missingNutrition"));
      return;
    }
    setEditPending(true);
    setError("");
    setNotice("");
    const supabase = createClient();
    if (name !== profileName) {
      const taken = await saveUsername(supabase, userId, name, "update");
      if (taken) {
        setEditPending(false);
        setError(failureText(taken));
        return;
      }
    }
    const social = await saveSocialProfile(supabase, userId, {
      username: name,
      display_name: nextDisplay,
      bio: normalizeBio(editBio),
      ciudad: normalizeCity(editCity),
      intereses: parseInterests(editInterests),
    });
    if (social) {
      setEditPending(false);
      setError(failureText(social));
      return;
    }
    if (mine && editGoal && editDiet) {
      const savedNutrition = await saveNutrition(supabase, userId, {
        objetivo: editGoal,
        dieta: editDiet,
        alergias: editAllergies,
        preferencias: editPreferences,
      });
      if (savedNutrition) {
        setEditPending(false);
        setError(failureText(savedNutrition));
        return;
      }
    }
    if (mine && editPeso && editAltura && editEdad && editSexo) {
      const savedTraining = await saveTrainingProfile(supabase, userId, {
        peso_kg: Number(editPeso.replace(",", ".")),
        altura_cm: Number(editAltura.replace(",", ".")),
        edad: Number(editEdad),
        sexo: editSexo,
        dias_entreno: editDias,
        lugar: editLugar,
        equipo_casa: training?.equipo_casa ?? ["bodyweight"],
        musculos: training?.musculos ?? ["full body"],
        estilo: editEstilo,
        tomas: training?.tomas ?? 4,
      });
      if (savedTraining) {
        setEditPending(false);
        setError(savedTraining === "missing" ? t("trainingMissing") : failureText(savedTraining));
        return;
      }
    }
    setEditPending(false);
    setNotice(t("saved"));
    setEditing(false);
    if (!mine) {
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
    const listed = await supabase.from("perfiles").select(PROFILE_SELECT).in("user_id", ids);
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
      <div className={`${cardClass} mx-auto max-w-lg text-center`}>
        <p className="break-words font-display text-3xl font-bold sm:text-4xl">@{requested || username}</p>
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
          <h1 className="mt-4 break-words font-display text-3xl font-bold sm:text-4xl">{t("setupTitle")}</h1>
          <p className="mt-2 text-base text-muted">{t("setupHint")}</p>
        </div>
        {error ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
        <form onSubmit={(event) => void saveName(event, "insert")} className={`${cardClass} rounded-3xl`}>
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
    <div className="mx-auto w-full max-w-4xl">
      {error && !editing ? <p className={`mb-4 ${errorText}`}>{error}</p> : null}
      {notice ? <p className="mb-4 text-sm font-semibold text-kcal">{notice}</p> : null}
      {loading ? <CardGridSkeleton media cols={2} label={common("loading")} /> : null}
      {!loading && profileId ? (
        <>
          <section className={`${cardClass} overflow-hidden p-0`}>
            <div className="h-20 bg-[radial-gradient(circle_at_12%_20%,color-mix(in_srgb,var(--lime)_35%,transparent),transparent_42%)] sm:h-24" />
            <div className="px-4 pb-5 sm:px-6">
              <div className="-mt-10 flex flex-col gap-4 sm:-mt-12 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-end gap-4">
                  <span className="grid h-20 w-20 shrink-0 place-items-center rounded-full border-4 border-surface bg-lime font-display text-4xl font-bold text-lime-ink sm:h-24 sm:w-24 sm:text-5xl">
                    {letter}
                  </span>
                  <div className="min-w-0 pb-1">
                    <h1 className="break-words font-display text-3xl font-bold leading-tight sm:text-4xl sm:leading-none">
                      {displayName || `@${profileName}`}
                    </h1>
                    {displayName ? <p className="mt-1 text-sm font-semibold text-muted">@{profileName}</p> : null}
                  </div>
                </div>
                {isSelf ? (
                  <button type="button" className={`${buttonSecondary} w-full sm:w-auto`} onClick={openEditor}>
                    <Pencil className="h-4 w-4" aria-hidden />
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

              {bio ? <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink">{bio}</p> : null}
              {city ? (
                <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-muted">
                  <MapPin className="h-4 w-4" aria-hidden />
                  {city}
                </p>
              ) : null}
              {interests.length > 0 ? (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {interests.map((interest) => (
                    <li
                      key={interest}
                      className="rounded-2xl bg-background px-3 py-1.5 text-sm font-semibold text-ink"
                    >
                      {t(`interest_${interest}`)}
                    </li>
                  ))}
                </ul>
              ) : null}

              <div className="mt-5 grid grid-cols-3 gap-2">
                <div className="min-w-0 rounded-2xl bg-background px-2 py-3 text-center sm:px-3">
                  <span className="block font-display text-3xl font-bold leading-none">
                    {formatNumber(visibleRecipes.length, locale)}
                  </span>
                  <span className="mt-1 block break-words text-xs font-semibold leading-tight text-muted">{t("statRecipes")}</span>
                </div>
                <button
                  type="button"
                  className="min-w-0 rounded-2xl bg-background px-2 py-3 text-center transition hover:bg-lime/20 sm:px-3"
                  onClick={() => void openPeople("followers")}
                >
                  <span className="block font-display text-3xl font-bold leading-none">
                    {formatNumber(followers, locale)}
                  </span>
                  <span className="mt-1 block break-words text-xs font-semibold leading-tight text-muted">{t("statFollowers")}</span>
                </button>
                <button
                  type="button"
                  className="min-w-0 rounded-2xl bg-background px-2 py-3 text-center transition hover:bg-lime/20 sm:px-3"
                  onClick={() => void openPeople("following")}
                >
                  <span className="block font-display text-3xl font-bold leading-none">
                    {formatNumber(followingCount, locale)}
                  </span>
                  <span className="mt-1 block break-words text-xs font-semibold leading-tight text-muted">{t("statFollowing")}</span>
                </button>
              </div>
            </div>
          </section>

          {mine && nutrition ? (
            <section className={`${cardClass} mt-4`}>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">{t("sectionNutrition")}</p>
              <p className="mt-1 text-sm text-muted">{t("nutritionPrivate")}</p>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("goal")}</dt>
                  <dd className="mt-1 font-semibold">{t(`goal_${nutrition.objetivo}`)}</dd>
                </div>
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("diet")}</dt>
                  <dd className="mt-1 font-semibold">{t(`diet_${nutrition.dieta}`)}</dd>
                </div>
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("allergies")}</dt>
                  <dd className="mt-2 flex flex-wrap gap-2">
                    {nutrition.alergias.length > 0 ? (
                      nutrition.alergias.map((item) => (
                        <span key={item} className="rounded-2xl border border-line px-2.5 py-1 text-sm font-semibold">
                          {t(`allergy_${item}`)}
                        </span>
                      ))
                    ) : (
                      <span className="text-sm text-muted">{t("none")}</span>
                    )}
                  </dd>
                </div>
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("preferences")}</dt>
                  <dd className="mt-2 flex flex-wrap gap-2">
                    {nutrition.preferencias.length > 0 ? (
                      nutrition.preferencias.map((item) => (
                        <span key={item} className="rounded-2xl border border-line px-2.5 py-1 text-sm font-semibold">
                          {t(`preference_${item}`)}
                        </span>
                      ))
                    ) : (
                      <span className="text-sm text-muted">{t("none")}</span>
                    )}
                  </dd>
                </div>
              </dl>
            </section>
          ) : null}

          {mine && training ? (
            <section className={`${cardClass} mt-4`}>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">{t("sectionTraining")}</p>
              <p className="mt-1 text-sm text-muted">{t("trainingPrivate")}</p>
              <dl className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("weight")}</dt>
                  <dd className="mt-1 font-semibold">{training.peso_kg}</dd>
                </div>
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("height")}</dt>
                  <dd className="mt-1 font-semibold">{training.altura_cm}</dd>
                </div>
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("days")}</dt>
                  <dd className="mt-1 font-semibold">{training.dias_entreno}</dd>
                </div>
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("place")}</dt>
                  <dd className="mt-1 font-semibold">{t(`place_${training.lugar}`)}</dd>
                </div>
                <div className="rounded-2xl bg-background px-3 py-3">
                  <dt className="text-xs font-semibold uppercase tracking-wide text-muted">{t("style")}</dt>
                  <dd className="mt-1 font-semibold">{t(`style_${training.estilo}`)}</dd>
                </div>
              </dl>
              <Link href="/programa" className={`${buttonSecondary} mt-4`}>
                {t("openProgram")}
              </Link>
            </section>
          ) : null}

          {mine && !training ? (
            <section className={`${cardClass} mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
              <div>
                <p className="font-semibold">{t("sectionTraining")}</p>
                <p className="mt-1 text-sm text-muted">{t("trainingMissing")}</p>
              </div>
              <Link href="/programa" className={buttonPrimary}>
                {t("openProgram")}
              </Link>
            </section>
          ) : null}

          {mine && !nutrition ? (
            <section className={`${cardClass} mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
              <div>
                <p className="font-semibold">{t("sectionNutrition")}</p>
                <p className="mt-1 text-sm text-muted">{t("nutritionMissing")}</p>
              </div>
              <button type="button" className={buttonPrimary} onClick={openEditor}>
                {t("completeNutrition")}
              </button>
            </section>
          ) : null}

          <section className="mt-8">
            <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between sm:gap-3">
              <h2 className="break-words font-display text-3xl font-bold leading-tight">{t("recipesTitle")}</h2>
            </div>
            {visibleRecipes.length === 0 ? (
              <EmptyState>{t("empty")}</EmptyState>
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {visibleRecipes.map((recipe) => {
                  const voted = indexed.voted.has(recipe.id);
                  const count = indexed.total.get(recipe.id) ?? 0;
                  return (
                    <li key={recipe.id} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
                      <button type="button" className="block w-full text-left" onClick={() => setOpen(recipe)}>
                        {recipe.imagen_url ? (
                          <img src={recipe.imagen_url} alt="" className="aspect-[16/10] w-full object-cover" />
                        ) : (
                          <span className="grid aspect-[16/10] w-full place-items-center bg-background font-display text-5xl font-bold text-lime">
                            {recipe.nombre.slice(0, 1).toLocaleUpperCase(locale)}
                          </span>
                        )}
                        <span className={`${eyebrowClass} block truncate px-3 pt-3`}>
                          {meals(recipe.tipo_comida)}
                          {recipe.metodos_coccion.length > 0
                            ? ` · ${formatCookMethods(recipe.metodos_coccion, cookMethods)}`
                            : ""}
                        </span>
                        <span className="block break-words px-3 pt-1 font-display text-2xl font-bold leading-tight">{recipe.nombre}</span>
                      </button>
                      <div className="flex items-center justify-between gap-2 px-3 py-3">
                        <button
                          type="button"
                          className={`inline-flex h-10 items-center gap-1.5 rounded-2xl px-3 text-sm font-semibold ${
                            voted ? "bg-lime text-lime-ink" : "border border-line bg-background text-ink"
                          }`}
                          aria-pressed={voted}
                          aria-label={voted ? community("unvote") : community("vote")}
                          title={canVote ? (voted ? community("unvote") : community("vote")) : community("needUsername")}
                          disabled={!canVote || votePending === recipe.id}
                          onClick={() => void vote(recipe)}
                        >
                          <ThumbsUp className={`h-4 w-4 ${voted ? "fill-current" : ""}`} aria-hidden />
                          {formatNumber(count, locale)}
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}
      {isSelf && editing ? (
        <Modal
          title={t("editProfile")}
          onClose={closeEditor}
          wide
          footer={
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className={buttonSecondary} onClick={closeEditor} disabled={editPending}>
                {common("cancel")}
              </button>
              <button type="submit" form="profile-edit-form" className={buttonPrimary} disabled={editPending}>
                {editPending ? auth("pending") : t("saveProfile")}
              </button>
            </div>
          }
        >
          <form
            id="profile-edit-form"
            onSubmit={(event) => void saveName(event, "update")}
            className="flex flex-col gap-5 pb-2"
          >
            {error ? <p className={errorText}>{error}</p> : null}
            <section className="flex flex-col gap-4">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">{t("sectionPublic")}</p>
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
              <label className="block text-base">
                <span className="mb-1.5 block text-sm font-semibold">{t("displayName")}</span>
                <input
                  className={inputClass}
                  value={editDisplayName}
                  minLength={2}
                  maxLength={DISPLAY_NAME_MAX}
                  required
                  onChange={(event) => setEditDisplayName(event.target.value)}
                />
              </label>
              <label className="block text-base">
                <span className="mb-1.5 block text-sm font-semibold">{t("bio")}</span>
                <textarea
                  className={textareaClass}
                  maxLength={BIO_MAX}
                  value={editBio}
                  onChange={(event) => setEditBio(event.target.value)}
                />
              </label>
              <label className="block text-base">
                <span className="mb-1.5 block text-sm font-semibold">{t("city")}</span>
                <input
                  className={inputClass}
                  value={editCity}
                  maxLength={CITY_MAX}
                  onChange={(event) => setEditCity(event.target.value)}
                />
              </label>
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">{t("interests")}</legend>
                <div className="flex flex-wrap gap-2">
                  {COOKING_INTERESTS.map((interest) => (
                    <FilterChip
                      key={interest}
                      active={editInterests.includes(interest)}
                      label={t(`interest_${interest}`)}
                      onClick={() => setEditInterests((current) => toggleValue(current, interest))}
                    />
                  ))}
                </div>
              </fieldset>
            </section>
            {mine ? (
              <section className="flex flex-col gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">{t("sectionNutrition")}</p>
                  <p className="mt-1 text-sm text-muted">{t("nutritionPrivate")}</p>
                </div>
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{t("goal")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {NUTRITION_GOALS.map((item) => (
                      <FilterChip
                        key={item}
                        active={editGoal === item}
                        label={t(`goal_${item}`)}
                        onClick={() => setEditGoal(item)}
                      />
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{t("diet")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {DIET_TYPES.map((item) => (
                      <FilterChip
                        key={item}
                        active={editDiet === item}
                        label={t(`diet_${item}`)}
                        onClick={() => setEditDiet(item)}
                      />
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{t("allergies")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {ALLERGIES.map((item) => (
                      <FilterChip
                        key={item}
                        active={editAllergies.includes(item)}
                        label={t(`allergy_${item}`)}
                        onClick={() => setEditAllergies((current) => toggleValue(current, item))}
                      />
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{t("preferences")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {FOOD_PREFERENCES.map((item) => (
                      <FilterChip
                        key={item}
                        active={editPreferences.includes(item)}
                        label={t(`preference_${item}`)}
                        onClick={() => setEditPreferences((current) => toggleValue(current, item))}
                      />
                    ))}
                  </div>
                </fieldset>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-lime">{t("sectionTraining")}</p>
                  <p className="mt-1 text-sm text-muted">{t("trainingPrivate")}</p>
                </div>
                <Field label={t("weight")}>
                  <input className={inputClass} inputMode="decimal" value={editPeso} onChange={(event) => setEditPeso(event.target.value)} />
                </Field>
                <Field label={t("height")}>
                  <input className={inputClass} inputMode="decimal" value={editAltura} onChange={(event) => setEditAltura(event.target.value)} />
                </Field>
                <Field label={t("age")}>
                  <input className={inputClass} inputMode="numeric" value={editEdad} onChange={(event) => setEditEdad(event.target.value)} />
                </Field>
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{t("sex")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {BODY_SEXES.map((item) => (
                      <FilterChip key={item} active={editSexo === item} label={t(`sex_${item}`)} onClick={() => setEditSexo(item)} />
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{t("days")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {TRAINING_DAYS.map((item) => (
                      <FilterChip key={item} active={editDias === item} label={String(item)} onClick={() => setEditDias(item)} />
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{t("place")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {TRAINING_PLACES.map((item) => (
                      <FilterChip
                        key={item}
                        active={editLugar === item}
                        label={t(`place_${item}`)}
                        onClick={() => setEditLugar(item)}
                      />
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">{t("style")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {TRAINING_STYLES.map((item) => (
                      <FilterChip
                        key={item}
                        active={editEstilo === item}
                        label={t(`style_${item}`)}
                        onClick={() => setEditEstilo(item)}
                      />
                    ))}
                  </div>
                </fieldset>
              </section>
            ) : null}
          </form>
        </Modal>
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
      {mine && profileId ? <DeleteAccountForm /> : null}
      {peopleKind ? (
        <Modal title={peopleKind === "followers" ? t("followersTitle") : t("followingTitle")} onClose={() => setPeopleKind(null)}>
          {peopleLoading ? <ListSkeleton rows={3} label={common("loading")} /> : null}
          {!peopleLoading && people.length === 0 ? <EmptyState>{t("peopleEmpty")}</EmptyState> : null}
          {people.length > 0 ? (
            <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
              {people.map((person) => (
                <li key={person.user_id}>
                  <Link
                    href={person.username === myUsername ? "/perfil" : `/comunidad/u/${person.username}`}
                    className="flex items-center gap-3 px-3 py-3 transition hover:bg-background"
                    onClick={() => setPeopleKind(null)}
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-lime font-display text-xl font-bold text-lime-ink">
                      {(person.display_name || person.username).slice(0, 1).toLocaleUpperCase(locale)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{person.display_name || `@${person.username}`}</span>
                      {person.display_name ? (
                        <span className="block truncate text-sm text-muted">@{person.username}</span>
                      ) : null}
                    </span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-muted" aria-hidden />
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
