import { Suspense } from "react";
import { PageFallback } from "@/components/PageFallback";
import { PerfilView } from "@/components/PerfilView";
import { Protected } from "@/components/Protected";

export default async function PerfilPage({
  params,
}: PageProps<"/[locale]/comunidad/u/[username]">) {
  const { username } = await params;
  return (
    <Suspense fallback={<PageFallback />}>
      <Protected>
        <PerfilView username={username} />
      </Protected>
    </Suspense>
  );
}
