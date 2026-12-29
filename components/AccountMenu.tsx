"use client";

import { CircleQuestionMark, Gift, LogOut, Salad, Scale, UserRound, Users, type LucideIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Link, usePathname } from "@/i18n/navigation";
import { signOutAction } from "@/lib/auth-actions";

const kitchenLinks = [
  { href: "/catalogo", key: "catalog", icon: Salad },
  { href: "/comunidad", key: "community", icon: Users },
  { href: "/navidad", key: "christmas", icon: Gift },
] as const;

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function MenuLink({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: "/catalogo" | "/comunidad" | "/navidad" | "/perfil" | "/ayuda" | "/terminos";
  label: string;
  icon: LucideIcon;
  active: boolean;
  onNavigate: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      className={`flex min-h-12 items-center gap-3 rounded-2xl px-3 text-base font-semibold transition ${
        active ? "bg-lime text-lime-ink" : "text-ink hover:bg-background"
      }`}
    >
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      {label}
    </Link>
  );
}

export function AccountMenuPanel({
  christmasOpen,
  onNavigate,
}: {
  christmasOpen: boolean;
  onNavigate: () => void;
}) {
  const t = useTranslations("nav");
  const footer = useTranslations("footer");
  const common = useTranslations("common");
  const pathname = usePathname();
  const locale = useLocale();
  const visibleKitchen = christmasOpen
    ? kitchenLinks
    : kitchenLinks.filter((item) => item.href !== "/navidad");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="px-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t("kitchen")}</p>
        <ul className="mt-2 flex flex-col gap-1">
          {visibleKitchen.map((item) => (
            <li key={item.href}>
              <MenuLink
                href={item.href}
                label={t(item.key)}
                icon={item.icon}
                active={isActive(pathname, item.href)}
                onNavigate={onNavigate}
              />
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="px-3 text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t("account")}</p>
        <ul className="mt-2 flex flex-col gap-1">
          <li>
            <MenuLink
              href="/perfil"
              label={t("profile")}
              icon={UserRound}
              active={isActive(pathname, "/perfil")}
              onNavigate={onNavigate}
            />
          </li>
          <li>
            <MenuLink
              href="/ayuda"
              label={footer("help")}
              icon={CircleQuestionMark}
              active={isActive(pathname, "/ayuda")}
              onNavigate={onNavigate}
            />
          </li>
          <li>
            <MenuLink
              href="/terminos"
              label={footer("terms")}
              icon={Scale}
              active={isActive(pathname, "/terminos")}
              onNavigate={onNavigate}
            />
          </li>
          <li className="flex min-h-12 items-center justify-between gap-3 rounded-2xl px-3">
            <span className="text-base font-semibold text-ink">{t("language")}</span>
            <LanguageSwitcher />
          </li>
          <li>
            <form action={signOutAction}>
              <input type="hidden" name="locale" value={locale} />
              <button
                type="submit"
                className="flex min-h-12 w-full items-center gap-3 rounded-2xl px-3 text-left text-base font-semibold text-ink transition hover:bg-background"
              >
                <LogOut className="h-5 w-5 shrink-0" aria-hidden />
                {common("signOut")}
              </button>
            </form>
          </li>
        </ul>
      </div>
    </div>
  );
}

export function isSecondaryPath(pathname: string, christmasOpen: boolean) {
  const hrefs = christmasOpen
    ? (["/catalogo", "/comunidad", "/perfil", "/navidad"] as const)
    : (["/catalogo", "/comunidad", "/perfil"] as const);
  return (
    hrefs.some((href) => isActive(pathname, href)) ||
    isActive(pathname, "/ayuda") ||
    isActive(pathname, "/terminos") ||
    isActive(pathname, "/privacidad") ||
    isActive(pathname, "/cookies") ||
    isActive(pathname, "/aviso-legal")
  );
}
