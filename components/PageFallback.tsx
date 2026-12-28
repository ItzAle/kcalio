"use client";

import { useTranslations } from "next-intl";
import { ListSkeleton } from "@/components/ui";

export function PageFallback() {
  const t = useTranslations("common");
  return <ListSkeleton label={t("loading")} />;
}
