import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

function authKey(email: string) {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
}

export async function consumeAuthQuota(supabase: SupabaseClient, email: string) {
  const { data, error } = await supabase.rpc("consumir_cupo_auth", {
    p_clave: authKey(email),
    p_max: 10,
    p_window_seconds: 900,
  });
  if (error) {
    console.error("auth-rate-limit", error.message.slice(0, 200));
    return false;
  }
  return data === true;
}
