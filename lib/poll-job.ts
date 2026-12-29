type JobPayload = {
  jobId?: string;
  estado?: string;
  resultado?: unknown;
  error?: string;
};

export class JobError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.name = "JobError";
    this.code = code;
  }
}

function asPayload(value: unknown): JobPayload {
  if (!value || typeof value !== "object") return {};
  return value as JobPayload;
}

export function jobErrorCode(error: unknown) {
  if (error instanceof JobError) return error.code;
  if (error instanceof DOMException && error.name === "AbortError") return "network";
  if (error instanceof Error && error.message) return error.message;
  return "gemini";
}

export async function waitForJob(jobId: string, timeoutMs: number, signal?: AbortSignal) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (signal?.aborted) throw new DOMException("Aborted", "AbortError");
    const response = await fetch(`/api/jobs/${jobId}`, { signal });
    const payload = asPayload(await response.json().catch(() => null));
    if (!response.ok) {
      throw new JobError(payload.error || "gemini");
    }
    if (payload.estado === "listo") return payload.resultado;
    if (payload.estado === "error") {
      throw new JobError(payload.error || "gemini");
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new JobError("busy");
}

export async function postJob(url: string, init: RequestInit, timeoutMs: number) {
  const response = await fetch(url, init);
  const payload = asPayload(await response.json().catch(() => null));
  if (response.status === 202 && payload.jobId) {
    return waitForJob(payload.jobId, timeoutMs, init.signal ?? undefined);
  }
  if (!response.ok || payload.error) {
    throw new JobError(payload.error || "gemini");
  }
  return payload;
}
