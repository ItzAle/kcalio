"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { FilterChip, buttonPrimary, buttonSecondary, cardClass, inputClass } from "@/components/ui";
import { signUpAction, type AuthFormState } from "@/lib/auth-actions";
import {
  isDisplayName,
  isUsername,
  missingSocial,
  normalizeDisplayName,
  normalizeUsername,
  usernameAvailable,
} from "@/lib/social";
import { createClient } from "@/lib/supabase/client";
import {
  ALLERGIES,
  BIO_MAX,
  CITY_MAX,
  COOKING_INTERESTS,
  DIET_TYPES,
  DISPLAY_NAME_MAX,
  FOOD_PREFERENCES,
  NUTRITION_GOALS,
  type Allergy,
  type CookingInterest,
  type DietType,
  type FoodPreference,
  type NutritionGoal,
} from "@/lib/types";

const initialState: AuthFormState = { error: "", info: "" };
const textareaClass =
  "min-h-24 w-full rounded-2xl border border-line bg-background px-3 py-3 text-base text-ink outline-none transition focus:border-lime focus:ring-2 focus:ring-lime/40";

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${buttonPrimary} w-full`} disabled={pending} aria-busy={pending}>
      {pending ? pendingLabel : label}
    </button>
  );
}

function toggleValue<T extends string>(list: T[], value: T) {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

const REGISTER_DRAFT_KEY = "fatfit-register-draft";

type RegisterDraft = {
  step: number;
  email: string;
  username: string;
  displayName: string;
  bio: string;
  city: string;
};

function readRegisterDraft(): RegisterDraft {
  const empty: RegisterDraft = {
    step: 1,
    email: "",
    username: "",
    displayName: "",
    bio: "",
    city: "",
  };
  if (typeof window === "undefined") return empty;
  try {
    const raw = sessionStorage.getItem(REGISTER_DRAFT_KEY);
    if (!raw) return empty;
    const draft = JSON.parse(raw) as Record<string, unknown>;
    return {
      step: typeof draft.step === "number" && draft.step >= 1 && draft.step <= 3 ? draft.step : 1,
      email: typeof draft.email === "string" ? draft.email : "",
      username: typeof draft.username === "string" ? draft.username : "",
      displayName: typeof draft.displayName === "string" ? draft.displayName : "",
      bio: typeof draft.bio === "string" ? draft.bio : "",
      city: typeof draft.city === "string" ? draft.city : "",
    };
  } catch {
    sessionStorage.removeItem(REGISTER_DRAFT_KEY);
    return empty;
  }
}

export function RegisterWizard() {
  const t = useTranslations("auth");
  const profile = useTranslations("profile");
  const common = useTranslations("common");
  const locale = useLocale();
  const [state, formAction] = useActionState(signUpAction, initialState);
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [city, setCity] = useState("");
  const [interests, setInterests] = useState<CookingInterest[]>([]);
  const [goal, setGoal] = useState<NutritionGoal | "">("");
  const [diet, setDiet] = useState<DietType | "">("");
  const [allergies, setAllergies] = useState<Allergy[]>([]);
  const [preferences, setPreferences] = useState<FoodPreference[]>([]);
  const [localError, setLocalError] = useState("");
  const [checking, setChecking] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [draftReady, setDraftReady] = useState(false);

  useEffect(() => {
    const draft = readRegisterDraft();
    const timer = window.setTimeout(() => {
      setStep(draft.step);
      setEmail(draft.email);
      setUsername(draft.username);
      setDisplayName(draft.displayName);
      setBio(draft.bio);
      setCity(draft.city);
      setDraftReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!draftReady) return;
    sessionStorage.setItem(
      REGISTER_DRAFT_KEY,
      JSON.stringify({ step, email, username, displayName, bio, city }),
    );
  }, [draftReady, step, email, username, displayName, bio, city]);

  const error = localError || state.error;
  const stepLabel = useMemo(() => t("stepOf", { current: step, total: 3 }), [step, t]);

  async function goNext() {
    setLocalError("");
    if (step === 1) {
      const name = normalizeUsername(username);
      if (!email.trim() || !password) {
        setLocalError(t("missingFields"));
        return;
      }
      if (!name) {
        setLocalError(t("missingUsername"));
        return;
      }
      if (!isUsername(name)) {
        setLocalError(t("invalidUsername"));
        return;
      }
      if (!password.trim()) {
        setLocalError(t("passwordSpaces"));
        return;
      }
      if (password.length < 6) {
        setLocalError(t("weakPassword"));
        return;
      }
      setChecking(true);
      const available = await usernameAvailable(createClient(), name);
      setChecking(false);
      if (available.error) {
        setLocalError(missingSocial(available.error) ? t("missingProfile") : t("genericError"));
        return;
      }
      if (!available.available) {
        setLocalError(t("usernameTaken"));
        return;
      }
      setUsername(name);
      setStep(2);
      return;
    }
    if (step === 2) {
      const name = normalizeDisplayName(displayName);
      if (!name) {
        setLocalError(t("missingDisplayName"));
        return;
      }
      if (!isDisplayName(name)) {
        setLocalError(t("invalidDisplayName"));
        return;
      }
      setDisplayName(name);
      setStep(3);
    }
  }

  return (
    <form
      action={formAction}
      className={`${cardClass} mx-auto flex w-full max-w-md flex-col gap-4`}
      onSubmit={(event) => {
        if (step < 3) {
          event.preventDefault();
          void goNext();
          return;
        }
        if (!goal || !diet) {
          event.preventDefault();
          setLocalError(t("missingNutrition"));
          return;
        }
        if (!acceptedTerms) {
          event.preventDefault();
          setLocalError(t("mustAcceptTerms"));
          return;
        }
        setLocalError("");
        sessionStorage.removeItem(REGISTER_DRAFT_KEY);
      }}
    >
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="password" value={password} />
      <input type="hidden" name="username" value={username} />
      <input type="hidden" name="display_name" value={displayName} />
      <input type="hidden" name="bio" value={bio} />
      <input type="hidden" name="ciudad" value={city} />
      {interests.map((interest) => (
        <input key={interest} type="hidden" name="intereses" value={interest} />
      ))}
      <input type="hidden" name="objetivo" value={goal} />
      <input type="hidden" name="dieta" value={diet} />
      {acceptedTerms ? <input type="hidden" name="accept_terms" value="yes" /> : null}
      {allergies.map((allergy) => (
        <input key={allergy} type="hidden" name="alergias" value={allergy} />
      ))}
      {preferences.map((preference) => (
        <input key={preference} type="hidden" name="preferencias" value={preference} />
      ))}

      <p className="font-display text-sm font-bold uppercase tracking-[0.18em] text-lime">{common("appName")}</p>
      <p className="text-sm font-semibold text-muted">{stepLabel}</p>
      <div className="flex gap-2" aria-hidden>
        {[1, 2, 3].map((item) => (
          <span
            key={item}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
              step >= item ? "bg-lime" : "bg-line"
            }`}
          />
        ))}
      </div>
      <h1 className="break-words font-display text-3xl font-bold leading-tight sm:text-4xl sm:leading-none">{t("registerTitle")}</h1>
      <div key={step} className="step-in flex flex-col gap-4">
      <p className="text-base text-muted">
        {step === 1 ? t("stepAccountHint") : step === 2 ? t("stepSocialHint") : t("stepNutritionHint")}
      </p>

      {step === 1 ? (
        <>
          <label className="text-base">
            <span className="mb-1.5 block text-sm font-semibold">{t("email")}</span>
            <input
              className={inputClass}
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={error ? true : undefined}
            />
          </label>
          <label className="text-base">
            <span className="mb-1.5 block text-sm font-semibold">{t("username")}</span>
            <input
              className={inputClass}
              type="text"
              autoComplete="username"
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9_]{3,20}"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              aria-invalid={error ? true : undefined}
            />
            <span className="mt-1 block text-sm text-muted">{t("usernameHint")}</span>
          </label>
          <label className="text-base">
            <span className="mb-1.5 block text-sm font-semibold">{t("password")}</span>
            <input
              className={inputClass}
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={error ? true : undefined}
            />
            <span className="mt-1 block text-sm text-muted">{t("passwordHint")}</span>
          </label>
        </>
      ) : null}

      {step === 2 ? (
        <>
          <label className="text-base">
            <span className="mb-1.5 block text-sm font-semibold">{profile("displayName")}</span>
            <input
              className={inputClass}
              type="text"
              autoComplete="name"
              minLength={2}
              maxLength={DISPLAY_NAME_MAX}
              required
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
            <span className="mt-1 block text-sm text-muted">{profile("displayNameHint")}</span>
          </label>
          <label className="text-base">
            <span className="mb-1.5 block text-sm font-semibold">{profile("bio")}</span>
            <textarea
              className={textareaClass}
              maxLength={BIO_MAX}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
            />
            <span className="mt-1 block text-sm text-muted">{profile("bioHint")}</span>
          </label>
          <label className="text-base">
            <span className="mb-1.5 block text-sm font-semibold">{profile("city")}</span>
            <input
              className={inputClass}
              type="text"
              autoComplete="address-level2"
              maxLength={CITY_MAX}
              value={city}
              onChange={(event) => setCity(event.target.value)}
            />
          </label>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{profile("interests")}</legend>
            <div className="flex flex-wrap gap-2">
              {COOKING_INTERESTS.map((interest) => (
                <FilterChip
                  key={interest}
                  active={interests.includes(interest)}
                  label={profile(`interest_${interest}`)}
                  onClick={() => setInterests((current) => toggleValue(current, interest))}
                />
              ))}
            </div>
          </fieldset>
        </>
      ) : null}

      {step === 3 ? (
        <>
          <p className="text-sm text-muted">{profile("nutritionPrivate")}</p>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{profile("goal")}</legend>
            <div className="flex flex-wrap gap-2">
              {NUTRITION_GOALS.map((item) => (
                <FilterChip
                  key={item}
                  active={goal === item}
                  label={profile(`goal_${item}`)}
                  onClick={() => setGoal(item)}
                />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{profile("diet")}</legend>
            <div className="flex flex-wrap gap-2">
              {DIET_TYPES.map((item) => (
                <FilterChip
                  key={item}
                  active={diet === item}
                  label={profile(`diet_${item}`)}
                  onClick={() => setDiet(item)}
                />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{profile("allergies")}</legend>
            <p className="mb-2 text-sm text-muted">{profile("optionalHint")}</p>
            <div className="flex flex-wrap gap-2">
              {ALLERGIES.map((item) => (
                <FilterChip
                  key={item}
                  active={allergies.includes(item)}
                  label={profile(`allergy_${item}`)}
                  onClick={() => setAllergies((current) => toggleValue(current, item))}
                />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">{profile("preferences")}</legend>
            <p className="mb-2 text-sm text-muted">{profile("optionalHint")}</p>
            <div className="flex flex-wrap gap-2">
              {FOOD_PREFERENCES.map((item) => (
                <FilterChip
                  key={item}
                  active={preferences.includes(item)}
                  label={profile(`preference_${item}`)}
                  onClick={() => setPreferences((current) => toggleValue(current, item))}
                />
              ))}
            </div>
          </fieldset>
          <label className="flex items-start gap-3 text-sm text-ink">
            <input
              type="checkbox"
              className="mt-1 h-4 w-4 shrink-0 accent-lime"
              checked={acceptedTerms}
              onChange={(event) => setAcceptedTerms(event.target.checked)}
              required
            />
            <span>
              {t.rich("acceptTerms", {
                terms: (chunks) => (
                  <Link href="/terminos" className="font-semibold underline-offset-4 hover:underline">
                    {chunks}
                  </Link>
                ),
                privacy: (chunks) => (
                  <Link href="/privacidad" className="font-semibold underline-offset-4 hover:underline">
                    {chunks}
                  </Link>
                ),
              })}
            </span>
          </label>
        </>
      ) : null}
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-2xl border border-danger/40 bg-danger/10 px-3 py-2 text-sm font-semibold text-danger"
        >
          {error}
        </p>
      ) : null}
      {state.info ? (
        <p role="status" className="rounded-2xl border border-lime/40 bg-lime/15 px-3 py-2 text-sm font-semibold text-ink">
          {state.info}
        </p>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        {step > 1 ? (
          <button
            type="button"
            className={`${buttonSecondary} w-full sm:flex-1`}
            onClick={() => {
              setLocalError("");
              setStep((current) => current - 1);
            }}
          >
            {t("back")}
          </button>
        ) : null}
        {step < 3 ? (
          <button type="button" className={`${buttonPrimary} w-full sm:flex-1`} disabled={checking} onClick={() => void goNext()}>
            {checking ? t("pending") : t("next")}
          </button>
        ) : (
          <div className="sm:flex-1">
            <div className="[&>button]:w-full">
              <SubmitButton label={t("submitRegister")} pendingLabel={t("pending")} />
            </div>
          </div>
        )}
      </div>

      <p className="text-base text-muted">
        {t("hasAccount")}{" "}
        <Link href="/login" className="font-semibold text-ink">
          {t("loginLink")}
        </Link>
      </p>
      <Link href="/" className="text-sm font-semibold text-kcal">
        {t("backHome")}
      </Link>
    </form>
  );
}
