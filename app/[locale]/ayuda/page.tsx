import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HelpView } from "@/components/HelpView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("help");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

export default function HelpPage() {
  return <HelpView />;
}
