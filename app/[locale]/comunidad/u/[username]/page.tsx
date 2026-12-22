import { Suspense } from "react";
import { PageFallback } from "@/components/PageFallback";
import { PerfilView } from "@/components/PerfilView";
import { Protected } from "@/components/Protected";

async function PerfilContent({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return (
    <Protected>
      <PerfilView username={username} />
    </Protected>
  );
}

export default function PerfilPage({
  params,
}: PageProps<"/[locale]/comunidad/u/[username]">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <PerfilContent params={params} />
    </Suspense>
  );
}