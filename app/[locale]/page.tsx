import { Suspense } from "react";
import { ConfigMissing } from "@/components/ConfigMissing";
import { DashboardView } from "@/components/DashboardView";
import { PageFallback } from "@/components/PageFallback";
import { requireUser } from "@/lib/auth";
import { requestToday } from "@/lib/dates";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default function HomePage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <HomeScreen />
    </Suspense>
  );
}

async function HomeScreen() {
  const fecha = await requestToday();
  if (!getSupabaseEnv()) return <ConfigMissing />;
  await requireUser();
  return <DashboardView fecha={fecha} />;
}
