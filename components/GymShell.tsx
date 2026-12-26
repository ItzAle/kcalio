"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const tabs = [
  { href: "/gym/exercises" as const, key: "tabExercises" },
  { href: "/gym/routines" as const, key: "tabRoutines" },
  { href: "/gym/history" as const, key: "tabHistory" },
] as const;

export function GymShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations("gym");
  const pathname = usePathname();

  return (
    <div className="min-w-0">
      <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`min-h-11 shrink-0 rounded-2xl border px-4 py-2 text-sm font-semibold transition ${
                active ? "border-lime bg-lime text-lime-ink" : "border-line bg-surface text-ink"
              }`}
            >
              {t(tab.key)}
            </Link>
          );
        })}
      </div>
      {children}
      <p className="mt-8 text-xs text-muted">{t("attribution")}</p>
    </div>
  );
}
