import { generateMenuForUser } from "@/lib/menu-generate";
import { asRecord, asString, parseDistribucion } from "@/lib/parse";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_DISTRIBUTION, isLocale, type Locale } from "@/lib/types";

export const maxDuration = 180;

export async function POST(request: Request) {
  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch {
    return Response.json({ error: "config" }, { status: 500 });
  }

  const { data } = await supabase.auth.getUser();
  if (!data.user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const record = asRecord(body);
  const localeText = asString(record?.locale);
  const locale: Locale = isLocale(localeText) ? localeText : "es";
  const distribution =
    parseDistribucion(record?.distribucion) ??
    (record?.distribucion == null ? DEFAULT_DISTRIBUTION : null);
  if (!distribution) {
    return Response.json({ error: "invalid_distribution" }, { status: 400 });
  }

  const result = await generateMenuForUser(supabase, data.user.id, locale, distribution);
  if (result.error) {
    return Response.json({ error: result.error }, { status: result.status ?? 500 });
  }
  return Response.json(result.menu);
}
