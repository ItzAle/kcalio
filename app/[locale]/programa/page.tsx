import { Suspense } from "react";
import { ConfigMissing } from "@/components/ConfigMissing";
import { PageFallback } from "@/components/PageFallback";
import { ProgramView } from "@/components/ProgramView";
import { requireUser } from "@/lib/auth";
import { loadExerciseCatalog } from "@/lib/exercises";
import { requestToday } from "@/lib/request-dates";
import { getSupabaseEnv } from "@/lib/supabase/env";

async function ProgramScreen() {
  const fecha = await requestToday();
  if (!getSupabaseEnv()) return <ConfigMissing />;
  await requireUser();
  const exercises = await loadExerciseCatalog();
  return <ProgramView fecha={fecha} exercises={exercises} />;
}

export default function ProgramPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <ProgramScreen />
    </Suspense>
  );
}
