import { Suspense } from "react";
import { PageFallback } from "@/components/PageFallback";
import { PerfilView } from "@/components/PerfilView";
import { Protected } from "@/components/Protected";

export default function MiPerfilPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <Protected>
        <PerfilView mine />
      </Protected>
    </Suspense>
  );
}
