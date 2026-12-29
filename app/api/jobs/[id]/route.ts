import { isGuardFail, requireApiUser } from "@/lib/api-guard";
import { parseJobRow } from "@/lib/jobs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireApiUser("jobs-read");
  if (isGuardFail(guard)) return guard.response;
  const { id } = await context.params;
  if (!id) return Response.json({ error: "invalid" }, { status: 400 });

  const { data, error } = await guard.supabase
    .from("trabajos_ia")
    .select("id, estado, resultado, error")
    .eq("id", id)
    .eq("user_id", guard.userId)
    .maybeSingle();
  if (error) return Response.json({ error: "schema" }, { status: 500 });
  const job = parseJobRow(data);
  if (!job) return Response.json({ error: "invalid" }, { status: 404 });
  return Response.json(job);
}
