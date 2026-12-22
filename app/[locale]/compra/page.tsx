import { Suspense } from "react";
import { CompraView } from "@/components/CompraView";
import { PageFallback } from "@/components/PageFallback";
import { Protected } from "@/components/Protected";

export default function CompraPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Protected>
        <CompraView />
      </Protected>
    </Suspense>
  );
}
