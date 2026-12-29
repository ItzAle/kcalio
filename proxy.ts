import createMiddleware from "next-intl/middleware";
import { type NextRequest, NextResponse } from "next/server";
import { routing } from "./i18n/routing";
import { originFromRequest } from "./lib/request-origin";
import { isLegalPath } from "./lib/site";
import { updateSession } from "./lib/supabase/proxy";

const handleI18n = createMiddleware(routing);

function splitLocale(pathname: string) {
  const [, maybe, ...parts] = pathname.split("/");
  if (maybe !== "es" && maybe !== "en") return null;
  const rest = `/${parts.join("/")}`.replace(/\/$/, "") || "/";
  return { locale: maybe, rest };
}

function publicUrl(request: NextRequest, pathname: string) {
  const url = new URL(pathname, originFromRequest(request));
  url.search = request.nextUrl.search;
  return url;
}

function redirectWithCookies(request: NextRequest, from: NextResponse, pathname: string) {
  const url = publicUrl(request, pathname);
  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of from.headers.getSetCookie()) {
    redirectResponse.headers.append("set-cookie", cookie);
  }
  return redirectResponse;
}

function authCallbackRedirect(request: NextRequest, from: NextResponse) {
  const code = request.nextUrl.searchParams.get("code");
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  if (!code && !tokenHash) return null;

  const url = publicUrl(request, tokenHash ? "/auth/confirm" : "/auth/callback");
  if (!url.searchParams.get("next")) {
    const location = splitLocale(request.nextUrl.pathname);
    const nextPath = location
      ? `/${location.locale}${location.rest === "/" ? "" : location.rest}`
      : `/${routing.defaultLocale}`;
    url.searchParams.set("next", nextPath);
  }
  url.searchParams.delete("error");
  url.searchParams.delete("error_code");
  url.searchParams.delete("error_description");
  const redirectResponse = NextResponse.redirect(url);
  for (const cookie of from.headers.getSetCookie()) {
    redirectResponse.headers.append("set-cookie", cookie);
  }
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api") || request.nextUrl.pathname.startsWith("/auth")) {
    const { response } = await updateSession(request, () => NextResponse.next({ request }));
    return response;
  }

  const { response, user } = await updateSession(request, () => handleI18n(request));
  const callbackRedirect = authCallbackRedirect(request, response);
  if (callbackRedirect) return callbackRedirect;

  const location = splitLocale(request.nextUrl.pathname);
  if (!location) return response;

  const authRoute = location.rest === "/login" || location.rest === "/registro";
  const publicRoute = location.rest === "/" || authRoute || isLegalPath(location.rest);
  if (!user && !publicRoute) {
    return redirectWithCookies(request, response, `/${location.locale}/login`);
  }
  if (user && authRoute) {
    return redirectWithCookies(request, response, `/${location.locale}`);
  }
  return response;
}

export const config = {
  matcher: "/((?!_next|_vercel|.*\\..*).*)",
};
