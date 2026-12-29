import { NextResponse, type NextRequest } from "next/server";
import { loginConfirmErrorPath, safeNextPath } from "@/lib/auth-callback";
import { markEmailVerified } from "@/lib/email-verify";
import { originFromRequest } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function GET(request: NextRequest) {
  const origin = originFromRequest(request);
  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"));
  const failUrl = new URL(loginConfirmErrorPath(nextPath), origin);
  const code = request.nextUrl.searchParams.get("code");

  if (!code || !getSupabaseEnv()) {
    return NextResponse.redirect(failUrl);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) return NextResponse.redirect(failUrl);

  const { data } = await supabase.auth.getUser();
  if (data.user) await markEmailVerified(data.user.id);

  return NextResponse.redirect(new URL(nextPath, origin));
}
