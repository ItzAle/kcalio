"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { Locale } from "@/lib/types";

const locales: Locale[] = ["es", "en"];

export function LanguageSwitcher() {
  const t = useTranslations("nav");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();

  return (
    <div
      className="inline-flex rounded-2xl border border-line bg-surface p-0.5 text-xs font-bold"
      role="group"
      aria-label={t("language")}
    >
      {locales.map((code) => {
        const active = locale === code;
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            className={`min-h-9 rounded-xl px-2.5 py-1.5 uppercase transition ${
              active ? "bg-lime text-lime-ink" : "text-muted hover:text-ink"
            }`}
            onClick={() => {
              if (code !== locale) router.replace(pathname, { locale: code });
            }}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}
