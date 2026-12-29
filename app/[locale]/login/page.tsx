import { Suspense } from "react";
import { redirect } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { AuthForm } from "@/components/AuthForm";
import { ConfigMissing } from "@/components/ConfigMissing";
import { PageFallback } from "@/components/PageFallback";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default function LoginPage({ searchParams }: PageProps<"/[locale]/login">) {
  return (
    <Suspense fallback={<PageFallback />}>
      <LoginScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginScreen({
  searchParams,
}: {
  searchParams: PageProps<"/[locale]/login">["searchParams"];
}) {
  if (!getSupabaseEnv()) return <ConfigMissing />;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    const current = await rootLocale();
    redirect(`/${current}`);
  }
  const query = await searchParams;
  return <AuthForm confirmFailed={query.error === "confirm"} />;
}
