import { Suspense } from "react";
import { redirect } from "next/navigation";
import { locale as rootLocale } from "next/root-params";
import { RegisterWizard } from "@/components/RegisterWizard";
import { ConfigMissing } from "@/components/ConfigMissing";
import { PageFallback } from "@/components/PageFallback";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";

export default function RegisterPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <RegisterScreen />
    </Suspense>
  );
}

async function RegisterScreen() {
  if (!getSupabaseEnv()) return <ConfigMissing />;
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (data.user) {
    const current = await rootLocale();
    redirect(`/${current}`);
  }
  return <RegisterWizard />;
}
