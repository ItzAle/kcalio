import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalDocument } from "@/components/LegalDocument";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal");
  return {
    title: t("noticeMetaTitle"),
    description: t("noticeMetaDescription"),
  };
}

export default function LegalNoticePage() {
  return <LegalDocument doc="notice" />;
}
