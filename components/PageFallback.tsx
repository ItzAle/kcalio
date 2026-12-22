"use client";

import { useTranslations } from "next-intl";

export function PageFallback() {
  const t = useTranslations("common");
  return <p className="text-base text-muted">{t("loading")}</p>;
}
