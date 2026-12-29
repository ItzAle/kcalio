"use client";

import { Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { InstagramIcon, XIcon } from "@/components/SocialIcons";
import { Link } from "@/i18n/navigation";
import { HELP_EMAIL, INSTAGRAM_URL, SOCIAL_HANDLE, X_URL } from "@/lib/site";

const legalLinks = [
  { href: "/terminos", key: "terms" },
  { href: "/privacidad", key: "privacy" },
  { href: "/cookies", key: "cookies" },
  { href: "/aviso-legal", key: "notice" },
  { href: "/ayuda", key: "help" },
] as const;

export function SiteFooter({ padForAppNav = false }: { padForAppNav?: boolean }) {
  const t = useTranslations("footer");
  const common = useTranslations("common");

  return (
    <footer
      className={`mt-auto border-t border-line ${padForAppNav ? "pb-24 md:pb-0" : ""}`}
    >
      <div className="mx-auto flex w-full min-w-0 max-w-6xl flex-col gap-8 px-3 py-8 sm:px-4">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 max-w-sm">
            <p className="font-display text-2xl font-bold leading-none">{common("appName")}</p>
            <p className="mt-2 text-sm text-muted">{t("tagline")}</p>
          </div>
          <div className="grid min-w-0 gap-6 sm:grid-cols-2">
            <nav aria-label={t("legal")}>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t("legal")}</p>
              <ul className="mt-3 flex flex-col gap-2">
                {legalLinks.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="text-sm font-semibold text-ink underline-offset-4 hover:underline">
                      {t(item.key)}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">{t("contact")}</p>
              <ul className="mt-3 flex flex-col gap-2">
                <li>
                  <a
                    href={`mailto:${HELP_EMAIL}`}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
                  >
                    <Mail className="h-4 w-4 shrink-0" aria-hidden />
                    {HELP_EMAIL}
                  </a>
                </li>
                <li>
                  <a
                    href={X_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
                  >
                    <XIcon className="h-4 w-4 shrink-0" />
                    {t("x", { handle: SOCIAL_HANDLE })}
                  </a>
                </li>
                <li>
                  <a
                    href={INSTAGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-sm font-semibold text-ink underline-offset-4 hover:underline"
                  >
                    <InstagramIcon className="h-4 w-4 shrink-0" />
                    {t("instagram", { handle: SOCIAL_HANDLE })}
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <p className="text-sm text-muted">{t("rights")}</p>
      </div>
    </footer>
  );
}
