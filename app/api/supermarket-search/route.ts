import { asRecord, asString } from "@/lib/parse";
import { searchSupermarketProducts } from "@/lib/supermarkets/search";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
  } catch {
    return Response.json({ error: "config" }, { status: 500 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const record = asRecord(body);
  const query = asString(record?.query);
  if (!query) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  try {
    const result = await searchSupermarketProducts(query, { refresh: record?.refresh === true });
    return Response.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.warn("supermarket-search", message.slice(0, 300));
    return Response.json({ query, products: [], cached: false, searchedTerms: [] });
  }
}
