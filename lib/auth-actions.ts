"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import en from "@/messages/en.json";
import es from "@/messages/es.json";
import { routing } from "@/i18n/routing";
import { requestOrigin } from "@/lib/request-origin";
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
import { consumeAuthQuota } from "@/lib/auth-rate-limit";
import {
  confirmLegacyUnconfirmedUser,
  readEmailVerified,
  sendVerifyEmail,
} from "@/lib/email-verify";
import { createAdminClient } from "@/lib/supabase/admin";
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
  | "emailSendFailed"
  | "passwordSpaces"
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

function passwordIssue(password: string): "missing" | "spaces" | "weak" | null {
  if (!password) return "missing";
  if (password.trim().length === 0) return "spaces";
  if (password.length < 6) return "weak";
  return null;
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
  if (message.includes("error sending confirmation email") || message.includes("error sending magic link")) {
    return "emailSendFailed";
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
  const passwordProblem = passwordIssue(password);
  if (passwordProblem === "spaces") return { error: text(locale, "passwordSpaces"), info: "" };
  if (passwordProblem === "weak") return { error: text(locale, "weakPassword"), info: "" };

  const supabase = await createClient();
  const allowed = await consumeAuthQuota(supabase, email);
  if (!allowed) return { error: text(locale, "rateLimit"), info: "" };
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const unconfirmed = (error.code ?? "") === "email_not_confirmed" || error.message.toLowerCase().includes("email not confirmed");
    if (!unconfirmed) return { error: text(locale, messageKey(error)), info: "" };
    const recovered = await confirmLegacyUnconfirmedUser(email);
    if (!recovered) return { error: text(locale, "emailNotConfirmed"), info: "" };
    const retry = await supabase.auth.signInWithPassword({ email, password });
    if (retry.error) return { error: text(locale, messageKey(retry.error)), info: "" };
  }
  revalidatePath("/", "layout");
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
  const passwordProblem = passwordIssue(password);
  if (passwordProblem === "spaces") return { error: text(locale, "passwordSpaces"), info: "" };
  if (passwordProblem === "weak") return { error: text(locale, "weakPassword"), info: "" };
  if (!username) return { error: text(locale, "missingUsername"), info: "" };
  if (!isUsername(username)) return { error: text(locale, "invalidUsername"), info: "" };
  if (!displayName) return { error: text(locale, "missingDisplayName"), info: "" };
  if (!isDisplayName(displayName)) return { error: text(locale, "invalidDisplayName"), info: "" };
  if (!profile) return { error: text(locale, "invalidDisplayName"), info: "" };
  if (!nutrition) return { error: text(locale, "missingNutrition"), info: "" };
  if (String(formData.get("accept_terms") ?? "") !== "yes") {
    return { error: text(locale, "mustAcceptTerms"), info: "" };
  }

  const supabase = await createClient();
  const allowed = await consumeAuthQuota(supabase, email);
  if (!allowed) return { error: text(locale, "rateLimit"), info: "" };
  const available = await usernameAvailable(supabase, username);
  if (available.error) return { error: text(locale, messageKey({ message: available.error })), info: "" };
  if (!available.available) return { error: text(locale, "usernameTaken"), info: "" };

  const origin = await requestOrigin();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/auth/callback?next=/${locale}`,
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
  await sendVerifyEmail(supabase, email, `${origin}/auth/callback?next=/${locale}`);
  revalidatePath("/", "layout");
  redirect(`/${locale}`);
}

export async function resendVerifyEmailAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const locale = localeFrom(formData);
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.trim() ?? "";
  if (!data.user || !email) return { error: text(locale, "genericError"), info: "" };
  const verified = await readEmailVerified(data.user.id);
  if (verified) return { error: "", info: "" };
  const allowed = await consumeAuthQuota(supabase, email);
  if (!allowed) return { error: text(locale, "rateLimit"), info: "" };
  const origin = await requestOrigin();
  const sent = await sendVerifyEmail(supabase, email, `${origin}/auth/callback?next=/${locale}`);
  if (!sent) return { error: text(locale, "genericError"), info: "" };
  return { error: "", info: text(locale, "verifySent") };
}

export async function signOutAction(formData: FormData) {
  const locale = localeFrom(formData);
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect(`/${locale}`);
}

export async function deleteAccountAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const locale = localeFrom(formData);
  const confirm = String(formData.get("confirm") ?? "").trim();
  if (confirm !== "DELETE") return { error: text(locale, "deleteConfirm"), info: "" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: text(locale, "genericError"), info: "" };

  const admin = createAdminClient();
  if (!admin) return { error: text(locale, "deleteConfig"), info: "" };

  const { error } = await admin.auth.admin.deleteUser(data.user.id);
  if (error) return { error: text(locale, "genericError"), info: "" };
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect(`/${locale}`);
}
