"use client";

import {
  BookOpen,
  CalendarDays,
  Dumbbell,
  Ellipsis,
  House,
  ShoppingCart,
  UserRound,
  Video,
  X,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { AccountMenuPanel, isSecondaryPath } from "@/components/AccountMenu";
import { CookieNotice } from "@/components/CookieNotice";
import { EmailVerifyBanner } from "@/components/EmailVerifyBanner";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { SiteFooter } from "@/components/SiteFooter";
import { VideoIngestModal } from "@/components/VideoIngestModal";
import { buttonPrimary, buttonSecondary } from "@/components/ui";
import { Link, usePathname } from "@/i18n/navigation";
import { CLOSE_PAGE_MODALS_EVENT, OPEN_VIDEO_EVENT } from "@/lib/events";
import { useExitPresence } from "@/lib/presence";
import { isLegalPath } from "@/lib/site";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseEnv } from "@/lib/supabase/env";

const dailyLinks = [
  { href: "/", key: "home", icon: House },
  { href: "/recetas", key: "recipes", icon: BookOpen },
  { href: "/plan-diario", key: "plan", icon: CalendarDays },
  { href: "/compra", key: "shopping", icon: ShoppingCart },
  { href: "/gym", key: "gym", icon: Dumbbell },
] as const;

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({
  children,
  signedIn,
  christmasOpen,
  emailVerified,
  verifyEmail,
}: {
  children: React.ReactNode;
  signedIn: boolean;
  christmasOpen: boolean;
  emailVerified: boolean;
  verifyEmail: string;
}) {
  const t = useTranslations("nav");
  const landing = useTranslations("landing");
  const common = useTranslations("common");
  const pathname = usePathname();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [menuRoute, setMenuRoute] = useState<string | null>(null);
  const [authed, setAuthed] = useState(signedIn);
  const [seenSignedIn, setSeenSignedIn] = useState(signedIn);
  if (signedIn !== seenSignedIn) {
    setSeenSignedIn(signedIn);
    setAuthed(signedIn);
  }
  const menuRef = useRef<HTMLDivElement>(null);
  const routeKey = `${locale}:${pathname}`;
  const menuOpen = menuRoute === routeKey;
  const authRoute = pathname === "/login" || pathname === "/registro";
  const landingRoute = pathname === "/" && !authed;
  const legalRoute = isLegalPath(pathname);
  const guestLegal = legalRoute && !authed;
  const publicRoute = authRoute || landingRoute || guestLegal;
  const marketingChrome = landingRoute || guestLegal;
  const appChrome = authed && !publicRoute;
  const configured = Boolean(getSupabaseEnv());
  const secondaryActive = isSecondaryPath(pathname, christmasOpen);
  const dailyIndex = dailyLinks.findIndex((item) => isActive(pathname, item.href));
  const activeIndex = menuOpen || secondaryActive || dailyIndex < 0 ? 5 : dailyIndex;
  const sheetOpen = menuOpen && appChrome;
  const { present: sheetPresent, leaving: sheetLeaving } = useExitPresence(sheetOpen);

  useEffect(() => {
    if (!configured) return;
    const supabase = createClient();
    let cancelled = false;
    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled) setAuthed(Boolean(data.user));
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthed(Boolean(session));
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [configured, pathname, signedIn]);

  useEffect(() => {
    const openModal = () => {
      window.dispatchEvent(new Event(CLOSE_PAGE_MODALS_EVENT));
      setOpen(true);
    };
    window.addEventListener(OPEN_VIDEO_EVENT, openModal);
    return () => window.removeEventListener(OPEN_VIDEO_EVENT, openModal);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuRoute(null);
    }
    function onPointer(event: MouseEvent) {
      if (window.matchMedia("(max-width: 767px)").matches) return;
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuRoute(null);
      }
    }
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!sheetPresent) return;
    const previous = document.body.style.overflow;
    const media = window.matchMedia("(max-width: 767px)");
    if (media.matches) document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [sheetPresent]);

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

  function closeMenu() {
    setMenuRoute(null);
  }

  function toggleMenu() {
    setMenuRoute((current) => (current === routeKey ? null : routeKey));
  }

  return (
    <div className="flex min-h-full min-w-0 flex-1 flex-col">
      <header className="sticky top-0 z-40 border-b border-line bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div
          className={`mx-auto flex w-full min-w-0 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-4 ${
            marketingChrome ? "min-h-16 flex-wrap py-2" : "min-h-16 py-2"
          }`}
        >
          <Link href="/" className="shrink-0 font-display text-3xl font-bold leading-none tracking-tight text-ink">
            {common("appName")}
          </Link>
          {appChrome ? (
            <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label={t("menu")}>
              {dailyLinks.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center rounded-2xl px-3 py-2 text-sm font-semibold transition ${
                      active ? "bg-lime text-lime-ink" : "text-muted hover:bg-surface hover:text-ink"
                    }`}
                  >
                    {t(item.key)}
                  </Link>
                );
              })}
            </nav>
          ) : null}
          <div
            className={`ml-auto flex min-w-0 items-center gap-2 ${
              marketingChrome ? "max-sm:w-full max-sm:flex-wrap max-sm:justify-between" : ""
            }`}
          >
            {appChrome ? null : <LanguageSwitcher />}
            {marketingChrome ? (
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
            {appChrome ? (
              <button
                type="button"
                className={`${buttonPrimary} min-h-11 px-3`}
                onClick={() => {
                  window.dispatchEvent(new Event(CLOSE_PAGE_MODALS_EVENT));
                  setOpen(true);
                }}
              >
                <Video className="h-4 w-4" aria-hidden />
                <span className="max-sm:sr-only">{t("analyze")}</span>
              </button>
            ) : null}
            {appChrome ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl border transition active:scale-[0.98] ${
                    menuOpen || secondaryActive
                      ? "border-lime bg-lime text-lime-ink"
                      : "border-line bg-surface text-ink"
                  }`}
                  aria-label={t("account")}
                  aria-expanded={menuOpen}
                  aria-controls="account-menu"
                  onClick={toggleMenu}
                >
                  <UserRound className="h-4 w-4" />
                </button>
                {menuOpen ? (
                  <div
                    id="account-menu"
                    className="dropdown-in absolute right-0 top-[calc(100%+0.5rem)] z-50 hidden max-h-[min(32rem,calc(100dvh-6rem))] w-72 overflow-y-auto rounded-3xl border border-line bg-surface p-3 shadow-card md:block"
                  >
                    <AccountMenuPanel christmasOpen={christmasOpen} onNavigate={closeMenu} />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        {appChrome && !emailVerified && verifyEmail ? <EmailVerifyBanner email={verifyEmail} /> : null}
      </header>
      <main
        className={
          landingRoute
            ? "w-full flex-1"
            : `mx-auto w-full min-w-0 max-w-6xl flex-1 px-3 py-6 sm:px-4 ${publicRoute ? "pb-10" : "pb-28 md:pb-10"}`
        }
      >
        {landingRoute ? (
          children
        ) : (
          <div key={pathname} className="page-in min-w-0">
            {children}
          </div>
        )}
      </main>
      <SiteFooter padForAppNav={appChrome} />
      <CookieNotice padForAppNav={appChrome} />
      {appChrome ? (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-background/95 backdrop-blur md:hidden"
          aria-label={t("menu")}
          style={{ ["--nav-index" as string]: activeIndex }}
        >
          <span className="nav-pill" aria-hidden />
          <ul className="relative grid grid-cols-6 pb-[env(safe-area-inset-bottom)]">
            {dailyLinks.map((item) => {
              const Icon = item.icon;
              const active = !menuOpen && !secondaryActive && isActive(pathname, item.href);
              return (
                <li key={item.href} className="min-w-0">
                  <Link
                    href={item.href}
                    className={`relative z-10 flex min-w-0 flex-col items-center gap-1 px-0.5 py-2.5 text-center text-xs font-semibold leading-tight ${
                      active ? "text-lime-ink" : "text-muted"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="max-w-full break-words">{t(item.key)}</span>
                  </Link>
                </li>
              );
            })}
            <li className="min-w-0">
              <button
                type="button"
                className={`relative z-10 flex w-full min-w-0 flex-col items-center gap-1 px-0.5 py-2.5 text-center text-xs font-semibold leading-tight ${
                  menuOpen || secondaryActive ? "text-lime-ink" : "text-muted"
                }`}
                aria-expanded={menuOpen}
                aria-controls="more-menu"
                onClick={toggleMenu}
              >
                <Ellipsis className="h-5 w-5 shrink-0" aria-hidden />
                <span className="max-w-full break-words">{t("more")}</span>
              </button>
            </li>
          </ul>
        </nav>
      ) : null}
      {sheetPresent && appChrome ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className={`absolute inset-0 bg-black/50 ${sheetLeaving ? "backdrop-out" : "backdrop-in"}`}
            aria-label={t("closeMenu")}
            onClick={closeMenu}
          />
          <div
            id="more-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t("more")}
            className={`absolute inset-x-0 bottom-0 max-h-[min(85dvh,40rem)] overflow-y-auto rounded-t-3xl border-t border-line bg-surface px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 shadow-card ${
              sheetLeaving ? "sheet-out" : "sheet-in"
            }`}
          >
            <div className="mb-4 flex items-center gap-3">
              <h2 className="min-w-0 flex-1 font-display text-3xl font-bold leading-none">{t("more")}</h2>
              <button
                type="button"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-line bg-background text-ink transition active:scale-[0.98]"
                onClick={closeMenu}
                aria-label={t("closeMenu")}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <AccountMenuPanel christmasOpen={christmasOpen} onNavigate={closeMenu} />
          </div>
        </div>
      ) : null}
      {open ? <VideoIngestModal onClose={() => setOpen(false)} /> : null}
    </div>
  );
}
