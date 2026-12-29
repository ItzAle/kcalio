import { routing } from "@/i18n/routing";

const fallbackPath = `/${routing.defaultLocale}`;

export function safeNextPath(raw: string | null, fallback = fallbackPath) {
  if (!raw) return fallback;
  try {
    const parsed = new URL(raw, "http://local.invalid");
    if (parsed.origin !== "http://local.invalid") return fallback;
    if (!parsed.pathname.startsWith("/") || parsed.pathname.startsWith("//")) return fallback;
    if (parsed.pathname.startsWith("/auth")) return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function localeFromPath(path: string) {
  const maybe = path.split("/")[1];
  if (maybe === "en" || maybe === "es") return maybe;
  return routing.defaultLocale;
}

export function loginConfirmErrorPath(nextPath: string) {
  return `/${localeFromPath(nextPath)}/login?error=confirm`;
}
