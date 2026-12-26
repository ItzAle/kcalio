import { Suspense } from "react";
import { GymWorkoutView } from "@/components/GymWorkoutView";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";
import { loadExerciseCatalog } from "@/lib/exercises";

async function GymWorkoutScreen({
  params,
}: {
  params: Promise<{ routineId: string }>;
}) {
  const { routineId } = await params;
  const exercises = await loadExerciseCatalog();
  return (
    <Protected>
      <GymWorkoutView routineId={routineId} exercises={exercises} />
    </Protected>
  );
}

export default function GymWorkoutPage({
  params,
}: {
  params: Promise<{ routineId: string }>;
}) {
  return (
    <Suspense fallback={<PageFallback />}>
      <GymWorkoutScreen params={params} />
    </Suspense>
  );
}
