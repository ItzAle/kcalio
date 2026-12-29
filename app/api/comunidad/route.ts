import { loadCachedCommunityBank, loadCachedCommunityRecipes } from "@/lib/community-cache";
import {
  COMMUNITY_PAGE_SIZE,
  parseCommunityBank,
  parseCommunityFeedQuery,
  parseFeedRecipes,
} from "@/lib/community-feed";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  let supabase;
  try {
    supabase = await createClient();
  } catch {
    return Response.json({ error: "config" }, { status: 500 });
  }
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  if (url.searchParams.get("panel") === "ingredients") {
    const query = (url.searchParams.get("q") ?? "").trim().slice(0, 80);
    const cached = await loadCachedCommunityBank(query);
    if (cached) return Response.json({ ingredients: cached });
    const live = await supabase.rpc("banco_ingredientes_comunidad", { p_query: query || null });
    if (live.error) return Response.json({ error: "schema" }, { status: 500 });
    return Response.json({ ingredients: parseCommunityBank(live.data) });
  }

  const query = parseCommunityFeedQuery(url.searchParams);
  const cached = query.userIds ? null : await loadCachedCommunityRecipes(query);
  if (cached) {
    return Response.json({ recipes: cached, pageSize: COMMUNITY_PAGE_SIZE });
  }

  const live = await supabase.rpc("listar_recetas_comunidad", {
    p_limit: COMMUNITY_PAGE_SIZE,
    p_offset: query.offset,
    p_sort: query.sort,
    p_tipo: query.meal === "all" ? null : query.meal,
    p_metodo: query.method === "all" ? null : query.method,
    p_query: query.query || null,
    p_user_ids: query.userIds,
  });
  if (live.error) return Response.json({ error: "schema" }, { status: 500 });
  return Response.json({ recipes: parseFeedRecipes(live.data), pageSize: COMMUNITY_PAGE_SIZE });
}
