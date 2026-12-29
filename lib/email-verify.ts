import type { EmailOtpType, SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const verifyOtpTypes = new Set<EmailOtpType>(["signup", "invite", "magiclink", "email"]);

export function isEmailVerifyOtp(type: EmailOtpType) {
  return verifyOtpTypes.has(type);
}

export async function readEmailVerified(userId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("perfiles")
    .select("email_verified")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return true;
  if (!data) return false;
  return data.email_verified === true;
}

export async function markEmailVerified(userId: string) {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.from("perfiles").update({ email_verified: true }).eq("user_id", userId);
  return !error;
}

export async function markEmailUnverified(userId: string) {
  const admin = createAdminClient();
  if (!admin) return false;
  const { error } = await admin.from("perfiles").update({ email_verified: false }).eq("user_id", userId);
  return !error;
}

export async function sendVerifyEmail(supabase: SupabaseClient, email: string, redirectTo: string) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false,
      emailRedirectTo: redirectTo,
    },
  });
  return !error;
}

export async function confirmLegacyUnconfirmedUser(email: string) {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
  });
  const userId = data.user?.id;
  if (error || !userId) return null;
  const confirmed = await admin.auth.admin.updateUserById(userId, { email_confirm: true });
  if (confirmed.error) return null;
  await markEmailUnverified(userId);
  return userId;
}
