import { Suspense } from "react";
import { ConfigMissing } from "@/components/ConfigMissing";
import { PageFallback } from "@/components/PageFallback";
import { PlanView } from "@/components/PlanView";
import { requireUser } from "@/lib/auth";
import { requestToday } from "@/lib/request-dates";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default function PlanPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <PlanScreen />
    </Suspense>
  );
}

async function PlanScreen() {
  const fecha = await requestToday();
  if (!getSupabaseEnv()) return <ConfigMissing />;
  await requireUser();
  return <PlanView fecha={fecha} />;
}
