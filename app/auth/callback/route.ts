import { NextResponse, type NextRequest } from "next/server";
import { loginConfirmErrorPath, safeNextPath } from "@/lib/auth-callback";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function GET(request: NextRequest) {
  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"));
  const failUrl = new URL(loginConfirmErrorPath(nextPath), request.nextUrl.origin);
  const code = request.nextUrl.searchParams.get("code");

  if (!code || !getSupabaseEnv()) {
    return NextResponse.redirect(failUrl);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(failUrl);

  return NextResponse.redirect(new URL(nextPath, request.nextUrl.origin));
}
