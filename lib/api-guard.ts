import { createClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export const API_RATE_MAX_CAP = 500;

export const API_RATE_LIMITS = {
  "ingest-video": { max: 8, windowSeconds: 3600 },
  "ingest-link": { max: 12, windowSeconds: 3600 },
  "ingest-navidad": { max: 12, windowSeconds: 3600 },
  "generate-menu": { max: 10, windowSeconds: 3600 },
  "generate-program": { max: 6, windowSeconds: 3600 },
  "suggest-recipe": { max: 20, windowSeconds: 3600 },
  "supermarket-search": { max: 60, windowSeconds: 3600 },
  "select-price": { max: 80, windowSeconds: 3600 },
  "jobs-read": { max: 180, windowSeconds: 60 },
} as const;

export type ApiRateEndpoint = keyof typeof API_RATE_LIMITS;

type GuardOk = {
  supabase: SupabaseClient;
  userId: string;
};

type GuardFail = {
  response: Response;
};

export async function requireApiUser(endpoint: ApiRateEndpoint): Promise<GuardOk | GuardFail> {
  let supabase: SupabaseClient;
  try {
    supabase = await createClient();
  } catch {
    return { response: Response.json({ error: "config" }, { status: 500 }) };
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return { response: Response.json({ error: "unauthorized" }, { status: 401 }) };
  }

  const limit = API_RATE_LIMITS[endpoint];
  if (limit.max > API_RATE_MAX_CAP) {
    console.error("rate-limit", `${endpoint} max ${limit.max} exceeds ${API_RATE_MAX_CAP}`);
    return { response: Response.json({ error: "config" }, { status: 500 }) };
  }
  const { data: allowed, error } = await supabase.rpc("consumir_cupo_api", {
    p_endpoint: endpoint,
    p_max: limit.max,
    p_window_seconds: limit.windowSeconds,
  });
  if (error) {
    console.error("rate-limit", error.message.slice(0, 200));
    return { response: Response.json({ error: "config" }, { status: 500 }) };
  }
  if (allowed !== true) {
    return { response: Response.json({ error: "busy" }, { status: 429 }) };
  }

  return { supabase, userId: data.user.id };
}

export function isGuardFail(result: GuardOk | GuardFail): result is GuardFail {
  return "response" in result;
}
