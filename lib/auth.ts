import { redirect } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function getOptionalUser() {
  if (!getSupabaseEnv()) return null;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}

export async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    const current = await rootLocale();
    redirect(`/${current}/login`);
  }
  return { supabase, user: data.user };
}
