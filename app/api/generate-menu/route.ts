import { isGuardFail, requireApiUser } from "@/lib/api-guard";
import { enqueueJob } from "@/lib/jobs";
import { generateMenuForUser } from "@/lib/menu-generate";
import { asRecord, asString, parseDistribucion } from "@/lib/parse";
import { DEFAULT_DISTRIBUTION, isLocale, type Locale } from "@/lib/types";

export const maxDuration = 180;

export async function POST(request: Request) {
  const guard = await requireApiUser("generate-menu");
  if (isGuardFail(guard)) return guard.response;
  const { supabase, userId } = guard;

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

  return enqueueJob(supabase, userId, "generate-menu", async () => {
    const result = await generateMenuForUser(supabase, userId, locale, distribution);
    if (result.error) {
      return Response.json({ error: result.error }, { status: result.status ?? 500 });
    }
    return Response.json(result.menu);
  });
}
