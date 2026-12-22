import { ConfigMissing } from "@/components/ConfigMissing";
import { requireUser } from "@/lib/auth";
import { getSupabaseEnv } from "@/lib/supabase/env";

export async function Protected({ children }: { children: React.ReactNode }) {
  if (!getSupabaseEnv()) return <ConfigMissing />;
  await requireUser();
  return children;
}
