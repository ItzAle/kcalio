import { loadCachedPublicProfile } from "@/lib/public-profile";
import { isUsername, normalizeUsername } from "@/lib/social";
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

  const username = normalizeUsername(new URL(request.url).searchParams.get("u") ?? "");
  if (!isUsername(username)) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }

  const cached = await loadCachedPublicProfile(username);
  if (!cached) return Response.json({ error: "missing" }, { status: 404 });
  return Response.json(cached);
}
