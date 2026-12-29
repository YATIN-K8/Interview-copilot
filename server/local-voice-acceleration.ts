import { fork, spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";

// Local development only. Keep hosted and personal providers independent.
export const nativeVoice = process.env.NODE_ENV !== "production" &&
  process.env.LOCAL_VOICE_ACCELERATION !== "0" && existsSync("./public/kvoice/onnx/model_quantized.onnx");
let worker: ChildProcess | undefined;
let rendering = false;
let idle: Promise<void> = Promise.resolve();

export async function cachedSpeech(text: string) {
  const index = [
    "Hi there! I'm Tiya, your AI interviewer. How are you doing today?",
    "Good to hear. Could you tell me a little about yourself?",
    "Thanks for sharing. Could you tell me a little about yourself?",
    "Thank you for your time. That concludes the interview.",
    "We're nearly out of time. You can add a final detail before the timer ends.",
  ].indexOf(text);
  if (index >= 0) return readFile("./public/kvoice/" + index + ".pcm").catch(() => undefined);
}

export async function renderSpeech(text: string, foreground = false) {
  // Don't start a second CPU-heavy browser model for a pending preview.
  if (foreground && rendering) await idle;
  if (!nativeVoice || rendering || text.length > 400) return;
  rendering = true;
  let notify!: () => void;
  idle = new Promise<void>(resolve => { notify = resolve; });
  try {
    if (!worker?.connected) {
      const { PATH, SystemRoot, TEMP, TMP, HOME, USERPROFILE } = process.env;
      worker = fork("./server/local-kokoro.cjs", [], {
        execArgv: [], serialization: "advanced", env: { NODE_ENV: process.env.NODE_ENV, PATH, SystemRoot, TEMP, TMP, HOME, USERPROFILE },
      });
    }
    const child = worker;
    return await new Promise<Buffer | undefined>(resolve => {
      const timeout = setTimeout(() => { child.kill(); fail(); }, 30000);
      function finish(value?: unknown) {
        clearTimeout(timeout);
        child.off("exit", fail).off("error", fail).off("message", finish);
        resolve(Buffer.isBuffer(value) && value.length ? value : undefined);
      }
      function fail() { worker = undefined; finish(); }
      child.once("message", finish).once("exit", fail).once("error", fail);
      child.send(text, error => { if (error) fail(); });
    });
  } catch {
    worker = undefined;
  } finally {
    rendering = false;
    notify();
  }
}

// Limit upload time on slow uplinks. Never write candidate audio to disk.
export function compactSpeech(pcm: Buffer, signal: AbortSignal): Promise<Blob | undefined> {
  if (!nativeVoice || signal.aborted || pcm.length < 32000) return Promise.resolve(undefined);
  return new Promise(resolve => {
    const encoder = spawn("ffmpeg", ["-nostdin", "-loglevel", "error", "-f", "s16le",
      "-ar", "16000", "-ac", "1", "-i", "pipe:0", "-c:a", "libopus", "-b:a", "40k",
      "-application", "voip", "-f", "webm", "pipe:1"],
      { windowsHide: true, timeout: 1800, signal, stdio: ["pipe", "pipe", "ignore"] });
    const chunks: Buffer[] = [];
    encoder.on("error", () => resolve(undefined));
    encoder.stdin.on("error", () => resolve(undefined));
    encoder.stdout.on("data", chunk => chunks.push(chunk));
    encoder.on("close", code => resolve(code === 0 && chunks.length
      ? new Blob([new Uint8Array(Buffer.concat(chunks))], { type: "audio/webm" }) : undefined));
    encoder.stdin.end(pcm);
  });
}
