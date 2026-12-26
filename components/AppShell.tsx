"use client";

import { BookOpen, CalendarDays, Gift, House, LogOut, ShoppingCart, UserRound, Users, Video } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { VideoIngestModal } from "@/components/VideoIngestModal";
import { buttonPrimary, buttonSecondary } from "@/components/ui";
import { Link, usePathname } from "@/i18n/navigation";
import { OPEN_VIDEO_EVENT } from "@/lib/events";
import { signOutAction } from "@/lib/auth-actions";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/env";

const links = [
  { href: "/", key: "home", icon: House },
  { href: "/recetas", key: "recipes", icon: BookOpen },
  { href: "/comunidad", key: "community", icon: Users },
  { href: "/compra", key: "shopping", icon: ShoppingCart },
  { href: "/plan-diario", key: "plan", icon: CalendarDays },
  { href: "/perfil", key: "profile", icon: UserRound },
] as const;

const desktopLinks = [
  { href: "/", key: "home", icon: House },
  { href: "/recetas", key: "recipes", icon: BookOpen },
  { href: "/comunidad", key: "community", icon: Users },
  { href: "/compra", key: "shopping", icon: ShoppingCart },
  { href: "/navidad", key: "christmas", icon: Gift },
  { href: "/plan-diario", key: "plan", icon: CalendarDays },
  { href: "/perfil", key: "profile", icon: UserRound },
] as const;

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  children,
  signedIn,
}: {
  children: React.ReactNode;
  signedIn: boolean;
}) {
  const t = useTranslations("nav");
  const landing = useTranslations("landing");
  const common = useTranslations("common");
  const pathname = usePathname();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [authed, setAuthed] = useState(signedIn);
  const authRoute = pathname === "/login" || pathname === "/registro";
  const landingRoute = pathname === "/" && !authed;
  const publicRoute = authRoute || landingRoute;
  const configured = Boolean(getSupabaseEnv());
  const activeIndex = Math.max(
    0,
    links.findIndex((item) => isActive(pathname, item.href)),
  );

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    supabase.auth.getUser().then(({ data }) => setAuthed(Boolean(data.user)));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthed(Boolean(session));
    });
    return () => data.subscription.unsubscribe();
  }, [configured]);

  useEffect(() => {
    const openModal = () => setOpen(true);
    window.addEventListener(OPEN_VIDEO_EVENT, openModal);
    return () => window.removeEventListener(OPEN_VIDEO_EVENT, openModal);
  }, []);

  useEffect(() => {
    const preventGesture = (event: Event) => {
      event.preventDefault();
    };
    const preventPinch = (event: TouchEvent) => {
      if (event.touches.length > 1) event.preventDefault();
    };
    document.addEventListener("gesturestart", preventGesture);
    document.addEventListener("gesturechange", preventGesture);
    document.addEventListener("touchmove", preventPinch, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", preventGesture);
      document.removeEventListener("gesturechange", preventGesture);
      document.removeEventListener("touchmove", preventPinch);
    };
  }, []);

  return (
    <div className="flex min-h-full min-w-0 flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-line bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div
          className={`mx-auto flex w-full min-w-0 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-4 ${
            landingRoute ? "min-h-16 flex-wrap py-2" : "min-h-16 py-2"
          }`}
        >
          <Link href="/" className="shrink-0 font-display text-3xl font-bold leading-none tracking-tight text-ink">
            {common("appName")}
          </Link>
          {publicRoute ? null : (
            <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label={common("appName")}>
              {desktopLinks.map((item) => {
                const Icon = item.icon;
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 rounded-2xl px-3 py-2 text-sm font-semibold transition ${
                      active ? "bg-lime text-lime-ink" : "text-muted hover:bg-surface hover:text-ink"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden />
                    {t(item.key)}
                  </Link>
                );
              })}
            </nav>
          )}
          <div
            className={`ml-auto flex min-w-0 items-center gap-2 ${
              landingRoute ? "max-sm:w-full max-sm:flex-wrap max-sm:justify-between" : ""
            }`}
          >
            <LanguageSwitcher />
            {landingRoute ? (
              <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                <Link
                  href="/login"
                  className={`${buttonSecondary} min-h-11 shrink-0 px-3 text-sm sm:text-base`}
                >
                  {landing("signIn")}
                </Link>
                <Link
                  href="/registro"
                  className={`${buttonPrimary} min-h-11 shrink-0 px-3 text-sm sm:text-base`}
                >
                  {landing("signUp")}
                </Link>
              </div>
            ) : null}
            {authed ? (
              <button
                type="button"
                className={`${buttonPrimary} min-h-11 px-3`}
                onClick={() => setOpen(true)}
              >
                <Video className="h-4 w-4" aria-hidden />
                <span className="max-sm:sr-only">{t("analyze")}</span>
              </button>
            ) : null}
            {authed ? (
              <form action={signOutAction}>
                <input type="hidden" name="locale" value={locale} />
                <button
                  type="submit"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-line bg-surface text-ink transition active:scale-[0.98]"
                  aria-label={common("signOut")}
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            ) : null}
          </div>
        </div>
      </header>
      <main
        className={
          landingRoute
            ? "w-full flex-1"
            : `rise mx-auto w-full min-w-0 max-w-6xl flex-1 px-3 py-6 sm:px-4 ${publicRoute ? "pb-10" : "pb-28 md:pb-10"}`
        }
      >
        {children}
      </main>
      {publicRoute || !authed ? null : (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background/95 backdrop-blur md:hidden"
          aria-label={common("appName")}
          style={{ ["--nav-index" as string]: activeIndex }}
        >
          <span className="nav-pill" aria-hidden />
          <ul className="relative grid grid-cols-6 pb-[env(safe-area-inset-bottom)]">
            {links.map((item) => {
              const Icon = item.icon;
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href} className="min-w-0">
                  <Link
                    href={item.href}
                    className={`relative z-10 flex min-w-0 flex-col items-center gap-1 px-0.5 py-2.5 text-center text-[10px] font-semibold leading-tight sm:text-[11px] ${
                      active ? "text-lime-ink" : "text-muted"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="max-w-full break-words">{t(item.key)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
      {open ? <VideoIngestModal onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
