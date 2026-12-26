import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { asRecord, asString } from "@/lib/parse";

const execFileAsync = promisify(execFile);
const WHISPER_TIMEOUT_MS = 45_000;

function whisperPythonPath() {
  return process.env.WHISPER_PYTHON_PATH || "C:\\tools\\whisper-venv\\Scripts\\python.exe";
}

function whisperScriptPath() {
  return process.env.WHISPER_SCRIPT_PATH || "C:\\tools\\transcribe.py";
}

function transcriptFromStdout(stdout: string) {
  const trimmed = stdout.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (typeof parsed === "string") return parsed.trim();
      const record = asRecord(parsed);
      const text = asString(record?.text) || asString(record?.transcript) || asString(record?.transcription);
      if (text) return text;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export async function transcribeMp4(filePath: string) {
  try {
    const { stdout } = await execFileAsync(whisperPythonPath(), [whisperScriptPath(), filePath], {
      timeout: WHISPER_TIMEOUT_MS,
      encoding: "utf-8",
      windowsHide: true,
      maxBuffer: 2_000_000,
    });
    return transcriptFromStdout(stdout);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "whisper_failed";
    console.error("whisper", detail.slice(0, 300));
    return "";
  }
}
