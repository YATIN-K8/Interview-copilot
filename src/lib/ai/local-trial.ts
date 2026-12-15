import "server-only";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { LLMProvider } from "./types";
import type { routes } from "./nvidia-trial";

export type Task = keyof typeof routes;
export function localTrial(owner: string) {
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.ANTIFIRM_SYNTHETIC_PREVIEW !== "1" ||
    !owner
  )
    return;
  let data;
  try {
    data = JSON.parse(
      readFileSync(join(homedir(), ".antifirm-local-trial.json"), "utf8"),
    );
  } catch {
    return;
  }
  if (
    data.owner !== owner ||
    !Number.isInteger(data.port) ||
    data.port < 1024 ||
    data.port > 65535 ||
    !/^[a-f0-9]{64}$/.test(data.token) ||
    !(Date.now() < data.expires)
  )
    return;
  return { base: "http://127.0.0.1:" + data.port, key: data.token as string };
}

export function localProvider(owner: string, task: Task): LLMProvider | null {
  const config = localTrial(owner);
  if (!config) return null;
  return {
    id: "local-trial",
    name: "Synthetic development",
    models: [],
    defaultModel: task,
    async generateResponse(params) {
      if (
        params.messages.some(
          (m) =>
            Array.isArray(m.content) &&
            m.content.some((part) => part.type === "image_url"),
        )
      )
        throw Error("Images not supported by local text routing");
      const res = await fetch(config.base + "/tasks/" + task, {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + config.key,
        },
        body: JSON.stringify({
          messages: params.messages,
          temperature: params.temperature,
          maxTokens: params.maxTokens,
          json: params.json,
        }),
        signal: AbortSignal.timeout(task === "generation" ? 20000 : 55000),
      });
      if (!res.ok) throw Error("Local provider unavailable");
      return res.json();
    },
    async *streamResponse(params) {
      yield (await this.generateResponse(params)).content;
    },
  };
}
