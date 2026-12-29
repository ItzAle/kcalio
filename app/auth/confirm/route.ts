import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { loginConfirmErrorPath, safeNextPath } from "@/lib/auth-callback";
import { isEmailVerifyOtp, markEmailVerified } from "@/lib/email-verify";
import { originFromRequest } from "@/lib/request-origin";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

const otpTypes = new Set<EmailOtpType>([
  "signup",
  "invite",
  "magiclink",
  "recovery",
  "email_change",
  "email",
]);

function otpType(value: string | null): EmailOtpType | null {
  if (!value) return null;
  return otpTypes.has(value as EmailOtpType) ? (value as EmailOtpType) : null;
}

export async function GET(request: NextRequest) {
  const origin = originFromRequest(request);
  const nextPath = safeNextPath(request.nextUrl.searchParams.get("next"));
  const failUrl = new URL(loginConfirmErrorPath(nextPath), origin);
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = otpType(request.nextUrl.searchParams.get("type"));

  if (!tokenHash || !type || !getSupabaseEnv()) {
    return NextResponse.redirect(failUrl);
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  if (error) return NextResponse.redirect(failUrl);
  if (isEmailVerifyOtp(type) && data.user) await markEmailVerified(data.user.id);

  return NextResponse.redirect(new URL(nextPath, origin));
}
