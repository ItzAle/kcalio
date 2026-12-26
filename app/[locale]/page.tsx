import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ConfigMissing } from "@/components/ConfigMissing";
import { DashboardView } from "@/components/DashboardView";
import { LandingView } from "@/components/LandingView";
import { PageFallback } from "@/components/PageFallback";
import { getOptionalUser } from "@/lib/auth";
import { requestChristmasSeason, requestToday } from "@/lib/request-dates";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing");
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

export default function HomePage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <HomeScreen />
    </Suspense>
  );
}

async function HomeScreen() {
  if (!getSupabaseEnv()) return <ConfigMissing />;
  const user = await getOptionalUser();
  if (!user) return <LandingView />;
  const fecha = await requestToday();
  const christmasOpen = await requestChristmasSeason();
  return <DashboardView fecha={fecha} christmasOpen={christmasOpen} />;
}
