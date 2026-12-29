import { isGuardFail, requireApiUser } from "@/lib/api-guard";
import { enqueueJob } from "@/lib/jobs";
import { asRecord, asString } from "@/lib/parse";
import { searchSupermarketProducts } from "@/lib/supermarkets/search";

export const maxDuration = 60;

export async function POST(request: Request) {
  const guard = await requireApiUser("supermarket-search");
  if (isGuardFail(guard)) return guard.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const record = asRecord(body);
  const query = asString(record?.query).slice(0, 80);
  if (!query) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  return enqueueJob(guard.supabase, guard.userId, "supermarket-search", async () => {
    try {
      const result = await searchSupermarketProducts(query, { refresh: record?.refresh === true });
      return Response.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      console.warn("supermarket-search", message.slice(0, 300));
      return Response.json({ query, products: [], cached: false, searchedTerms: [] });
    }
  });
}
