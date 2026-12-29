import { cacheLife, cacheTag } from "next/cache";
import {
  COMMUNITY_PAGE_SIZE,
  parseCommunityBank,
  parseFeedRecipes,
  type CommunityFeedQuery,
} from "@/lib/community-feed";
import { createAdminClient } from "@/lib/supabase/admin";

async function fetchCommunityRecipes(query: CommunityFeedQuery) {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("listar_recetas_comunidad", {
    p_limit: COMMUNITY_PAGE_SIZE,
    p_offset: query.offset,
    p_sort: query.sort,
    p_tipo: query.meal === "all" ? null : query.meal,
    p_metodo: query.method === "all" ? null : query.method,
    p_query: query.query || null,
    p_user_ids: query.userIds,
  });
  if (error) return null;
  return parseFeedRecipes(data);
}

async function fetchCommunityBank(query: string) {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.rpc("banco_ingredientes_comunidad", {
    p_query: query || null,
  });
  if (error) return null;
  return parseCommunityBank(data);
}

export async function loadCachedCommunityRecipes(query: CommunityFeedQuery) {
  "use cache";
  cacheLife("minutes");
  cacheTag("community-feed");
  return fetchCommunityRecipes(query);
}

export async function loadCachedCommunityBank(query: string) {
  "use cache";
  cacheLife("minutes");
  cacheTag("community-bank");
  return fetchCommunityBank(query);
}
