import { Suspense } from "react";
import { CatalogoView } from "@/components/CatalogoView";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";

export default function CatalogoPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Protected>
        <CatalogoView />
      </Protected>
    </Suspense>
  );
}
