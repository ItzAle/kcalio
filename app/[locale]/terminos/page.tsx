import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LegalDocument } from "@/components/LegalDocument";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("legal");
  return {
    title: t("termsMetaTitle"),
    description: t("termsMetaDescription"),
  };
}

export default function TermsPage() {
  return <LegalDocument doc="terms" />;
}
