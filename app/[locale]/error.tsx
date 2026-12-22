"use client";

import { useTranslations } from "next-intl";
import { buttonPrimary } from "@/components/ui";

export default function LocaleError({ reset }: { error: Error; reset: () => void }) {
  const t = useTranslations("common");
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="font-display text-3xl font-bold">{t("error")}</p>
      <button type="button" className={`${buttonPrimary} mt-4`} onClick={reset}>
        {t("retry")}
      </button>
    </div>
  );
}
