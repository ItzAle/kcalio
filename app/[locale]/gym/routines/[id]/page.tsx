import { Suspense } from "react";
import { GymRoutineEditor } from "@/components/GymRoutineEditor";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";
import { loadExerciseCatalog } from "@/lib/exercises";

async function GymRoutineScreen({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const exercises = await loadExerciseCatalog();
  return (
    <Protected>
      <GymRoutineEditor routineId={id} exercises={exercises} />
    </Protected>
  );
}

export default function GymRoutinePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<PageFallback />}>
      <GymRoutineScreen params={params} />
    </Suspense>
  );
}
