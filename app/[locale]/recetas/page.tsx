import { Suspense } from "react";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";
import { RecetasView } from "@/components/RecetasView";

export default function RecetasPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Protected>
        <RecetasView />
      </Protected>
    </Suspense>
  );
}
