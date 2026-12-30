import { IngestFailure } from "@/lib/gemini-ingest";
import { asRecord, asString } from "@/lib/parse";

const OLLAMA_TIMEOUT_MS = 90_000;

export type OllamaFallbackReason = "force" | "quota" | "timeout" | "network" | "unavailable";

export function forceOllamaFallback() {
  return process.env.FORCE_OLLAMA_FALLBACK === "true";
}

export function warnOllamaFallback(source: string, reason: OllamaFallbackReason) {
  console.warn(
    `[kcalio] Ollama fallback activated (${reason}) for ${source}. Gemini remains the primary provider. model=${ollamaModel()} base=${ollamaBaseUrl()}`,
  );
}

function ollamaBaseUrl() {
  return (process.env.OLLAMA_BASE_URL || "http://127.0.0.1:11434").replace(/\/$/, "");
}

function ollamaModel() {
  return process.env.OLLAMA_MODEL || "qwen2.5:7b";
}

function extractJsonText(raw: string) {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return (fenced?.[1] ?? trimmed).trim();
}

function messageContent(payload: unknown) {
  const record = asRecord(payload);
  const message = asRecord(record?.message);
  const content = message?.content;
  if (typeof content === "string") return content;
  if (content && typeof content === "object") return JSON.stringify(content);
  return asString(record?.response);
}

export async function generateOllamaJson(prompt: string, schema: unknown) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OLLAMA_TIMEOUT_MS);
  const model = ollamaModel();
  const baseUrl = ollamaBaseUrl();
  console.info(`[kcalio] Ollama request start model=${model} timeoutMs=${OLLAMA_TIMEOUT_MS}`);
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        messages: [
          {
            role: "user",
            content: [
              prompt,
              "Return only a JSON object that matches this schema. Do not wrap it in markdown.",
              JSON.stringify(schema),
            ].join("\n\n"),
          },
        ],
      }),
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
    const detail = timedOut
      ? "ollama_timeout"
      : error instanceof Error
        ? error.message
        : "ollama_unreachable";
    console.error("[kcalio] ollama", detail.slice(0, 300));
    throw new IngestFailure("gemini", detail);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let body = "";
    try {
      body = (await response.text()).slice(0, 300);
    } catch {
      body = "";
    }
    const detail = body ? `ollama_http_${response.status} ${body}` : `ollama_http_${response.status}`;
    console.error("[kcalio] ollama", detail);
    throw new IngestFailure("gemini", detail);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new IngestFailure("gemini", "ollama_invalid_response");
  }

  const text = extractJsonText(messageContent(payload));
  if (!text) {
    throw new IngestFailure("gemini", "ollama_empty_response");
  }
  try {
    JSON.parse(text);
  } catch {
    throw new IngestFailure("gemini", "ollama_invalid_json");
  }
  console.info(`[kcalio] Ollama request ok model=${model} chars=${text.length}`);
  return text;
}
