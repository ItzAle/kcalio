import { Suspense } from "react";
import { ComunidadView } from "@/components/ComunidadView";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";

export default function ComunidadPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Protected>
        <ComunidadView />
      </Protected>
    </Suspense>
  );
}
