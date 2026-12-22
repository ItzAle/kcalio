import { Suspense } from "react";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";
import { NavidadView } from "@/components/NavidadView";

export default function NavidadPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Protected>
        <NavidadView />
      </Protected>
    </Suspense>
  );
}
