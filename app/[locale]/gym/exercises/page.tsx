import { Suspense } from "react";
import { GymExercisesView } from "@/components/GymExercisesView";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";
import { loadExerciseCatalog } from "@/lib/exercises";

async function GymExercisesScreen() {
  const exercises = await loadExerciseCatalog();
  return (
    <Protected>
      <GymExercisesView exercises={exercises} />
    </Protected>
  );
}

export default function GymExercisesPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <GymExercisesScreen />
    </Suspense>
  );
}
