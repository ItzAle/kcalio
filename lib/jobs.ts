import { after } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";

export type JobState = "pendiente" | "listo" | "error";

type JobRow = {
  id: string;
  estado: JobState;
  resultado: unknown;
  error: string | null;
};

export async function enqueueJob(
  supabase: SupabaseClient,
  userId: string,
  tipo: string,
  work: () => Promise<Response>,
) {
  const { data, error } = await supabase
    .from("trabajos_ia")
    .insert({ user_id: userId, tipo, estado: "pendiente" })
    .select("id")
    .single();
  if (error || !data || typeof data.id !== "string") {
    return Response.json({ error: "schema" }, { status: 500 });
  }
  const jobId = data.id;
  after(async () => {
    try {
      const response = await work();
      const payload: unknown = await response.json().catch(() => ({ error: "gemini" }));
      const record = payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
      if (!response.ok || typeof record.error === "string") {
        await supabase
          .from("trabajos_ia")
          .update({
            estado: "error",
            error: typeof record.error === "string" ? record.error : "gemini",
            resultado: payload,
          })
          .eq("id", jobId)
          .eq("user_id", userId);
        return;
      }
      await supabase
        .from("trabajos_ia")
        .update({ estado: "listo", resultado: payload, error: null })
        .eq("id", jobId)
        .eq("user_id", userId);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message.slice(0, 200) : "gemini";
      console.error("job", tipo, message);
      await supabase
        .from("trabajos_ia")
        .update({ estado: "error", error: "gemini" })
        .eq("id", jobId)
        .eq("user_id", userId);
    }
  });
  return Response.json({ jobId }, { status: 202 });
}

export function parseJobRow(value: unknown): JobRow | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string") return null;
  if (record.estado !== "pendiente" && record.estado !== "listo" && record.estado !== "error") return null;
  return {
    id: record.id,
    estado: record.estado,
    resultado: record.resultado ?? null,
    error: typeof record.error === "string" ? record.error : null,
  };
}
