import { Suspense } from "react";
import { GymHistoryView } from "@/components/GymHistoryView";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";
import { loadExerciseCatalog } from "@/lib/exercises";

async function GymHistoryScreen() {
  const exercises = await loadExerciseCatalog();
  return (
    <Protected>
      <GymHistoryView exercises={exercises} />
    </Protected>
  );
}

export default function GymHistoryPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <GymHistoryScreen />
    </Suspense>
  );
}
