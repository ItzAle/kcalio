import { Suspense } from "react";
import { GymRoutinesView } from "@/components/GymRoutinesView";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";

export default function GymRoutinesPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Protected>
        <GymRoutinesView />
      </Protected>
    </Suspense>
  );
}
