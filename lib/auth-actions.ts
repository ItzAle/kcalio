"use server";

import { redirect } from "next/navigation";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { routing } from "@/i18n/routing";
import {
  isDisplayName,
  isUsername,
  missingSocial,
  normalizeDisplayName,
  normalizeUsername,
  nutritionFromForm,
  profileFromForm,
  usernameAvailable,
} from "@/lib/social";
import { createClient } from "@/lib/supabase/server";

export type AuthFormState = {
  error: string;
  info: string;
};

type Locale = (typeof routing.locales)[number];
type AuthKey = keyof typeof es.auth;

const catalogs = { es, en } as const;

type AuthMessageKey =
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "alreadyRegistered"
  | "weakPassword"
  | "rateLimit"
  | "invalidEmail"
  | "usernameTaken"
  | "missingProfile"
  | "genericError";

function localeFrom(formData: FormData): Locale {
  const value = String(formData.get("locale") ?? "");
  if (value === "en" || value === "es") return value;
  return routing.defaultLocale;
}

function text(locale: Locale, key: AuthKey) {
  return catalogs[locale].auth[key];
}

function credentials(formData: FormData) {
  return {
    email: String(formData.get("email") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
  };
}

function messageKey(error: { code?: string; message: string; status?: number }): AuthMessageKey {
  const code = error.code ?? "";
  const message = error.message.toLowerCase();
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "invalidCredentials";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "emailNotConfirmed";
  }
  if (
    code === "user_already_exists" ||
    code === "email_exists" ||
    message.includes("already registered") ||
    message.includes("already been registered")
  ) {
    return "alreadyRegistered";
  }
  if (code === "weak_password" || message.includes("password should be")) {
    return "weakPassword";
  }
  if (code === "email_address_invalid" || (message.includes("email address") && message.includes("invalid"))) {
    return "invalidEmail";
  }
  if (code === "over_request_rate_limit" || error.status === 429) return "rateLimit";
  if (message.includes("username_taken")) return "usernameTaken";
  if (missingSocial(message)) return "missingProfile";
  return "genericError";
}

export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const locale = localeFrom(formData);
  const { email, password } = credentials(formData);
  if (!email || !password) return { error: text(locale, "missingFields"), info: "" };
  if (password.length < 6) return { error: text(locale, "weakPassword"), info: "" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: text(locale, messageKey(error)), info: "" };
  redirect(`/${locale}`);
}

export async function signUpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const locale = localeFrom(formData);
  const { email, password } = credentials(formData);
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const displayName = normalizeDisplayName(String(formData.get("display_name") ?? ""));
  const profile = profileFromForm(formData);
  const nutrition = nutritionFromForm(formData);
  if (!email || !password) return { error: text(locale, "missingFields"), info: "" };
  if (!username) return { error: text(locale, "missingUsername"), info: "" };
  if (!isUsername(username)) return { error: text(locale, "invalidUsername"), info: "" };
  if (!displayName) return { error: text(locale, "missingDisplayName"), info: "" };
  if (!isDisplayName(displayName)) return { error: text(locale, "invalidDisplayName"), info: "" };
  if (!profile) return { error: text(locale, "invalidDisplayName"), info: "" };
  if (!nutrition) return { error: text(locale, "missingNutrition"), info: "" };
  if (password.length < 6) return { error: text(locale, "weakPassword"), info: "" };

  const supabase = await createClient();
  const available = await usernameAvailable(supabase, username);
  if (available.error) return { error: text(locale, messageKey({ message: available.error })), info: "" };
  if (!available.available) return { error: text(locale, "usernameTaken"), info: "" };

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        username: profile.username,
        display_name: profile.display_name,
        bio: profile.bio,
        ciudad: profile.ciudad,
        intereses: profile.intereses,
        objetivo: nutrition.objetivo,
        dieta: nutrition.dieta,
        alergias: nutrition.alergias,
        preferencias: nutrition.preferencias,
      },
    },
  });
  if (error) return { error: text(locale, messageKey(error)), info: "" };
  if (!data.session) return { error: "", info: text(locale, "checkEmail") };
  redirect(`/${locale}`);
}

export async function signOutAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/${locale}`);
}
