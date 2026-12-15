import { ModelCooldowns } from "./model-cooldowns";
import type { GenerationParams, LLMResponse } from "./types";

export const models = {
  kimi: "moonshotai/kimi-k3.1-pro",
  mistral: "mistralai/mistral-large-4-1t-a52b",
  ultra: "nvidia/nemotron-3-ultra-550b-a55b",
  flash: "z-ai/glm-5.3-flash",
  lightning: "nvidia/nemotron-3.5-lightning-30b-a3b",
} as const;
const planningModels = [models.ultra, models.kimi] as const;
const liveModels = [models.lightning, models.ultra] as const;
const evaluationModels = [models.kimi, models.ultra] as const;
export const routes = {
  resume: planningModels,
  generation: planningModels,
  plan: planningModels,
  interviewer: liveModels,
  copilot: liveModels,
  report: evaluationModels,
  feedback: planningModels,
  practice: liveModels,
} as const;
type Model = (typeof models)[keyof typeof models];
export const groqModel = "openai/gpt-oss-120b";
export const geminiModel = "gemini-3.1-flash-lite";
type Target = Model | typeof groqModel | typeof geminiModel;
type Credentials = { groq?: string; gemini?: string };
type Task = keyof typeof routes;

// Deliberately excluded from the public provider registry. Synthetic fixtures only.
export function trialRouter(
  key: string,
  request = fetch,
  keys: Credentials = {},
) {
  if (!key.trim()) throw Error("Missing trial credential");
  const cooldown = new ModelCooldowns();
  const planningCooldown = new ModelCooldowns();
  return async (
    task: Task,
    params: GenerationParams,
    override?: readonly Model[],
  ) => {
    const planning = task === "generation" && !override;
    const realtime =
      task === "copilot" || task === "interviewer" || task === "practice";
    if (
      params.stream ||
      params.messages.some((m) => typeof m.content !== "string")
    )
      throw Error("Text only");
    const backups: Target[] = [];
    if (keys.gemini?.trim()) backups.push(geminiModel);
    if (keys.groq?.trim()) backups.push(groqModel);
    const primary = routes[task];
    const order: readonly Target[] = override ?? [...primary, ...backups];
    // Single-model diagnostics can wait for queued reasoning models.
    const deadline =
      Date.now() +
      (override?.length === 1
        ? 120000
        : planning
          ? 19000
          : realtime
            ? 8000
            : 46000);
    const attempts: string[] = [];
    const failures: string[] = [];
    const controller = new AbortController();
    const attempt = async (model: Target) => {
      if (controller.signal.aborted) return;
      const groq = model === groqModel;
      const gemini = model === geminiModel;
      const provider = groq ? "groq" : gemini ? "gemini" : "nvidia";
      const token = groq ? keys.groq : gemini ? keys.gemini : key;
      if (!token || !cooldown.available(model) || !cooldown.available(provider))
        return;
      if (planning && !planningCooldown.available(model)) return;
      const endpoint = groq
        ? "https://api.groq.com/openai/v1/chat/completions"
        : gemini
          ? "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
          : "https://integrate.api.nvidia.com/v1/chat/completions";
      const remaining = deadline - Date.now();
      if (remaining <= 0) return;
      // Reserve time for the final provider even after two slow responses.
      const limit = realtime
        ? groq
          ? 3500
          : gemini
            ? 1200
            : 3000
        : planning
          ? groq
            ? remaining
            : gemini
              ? 1500
              : model === models.ultra
                ? 6500
                : 5500
          : groq
            ? remaining
            : gemini
              ? 2000
              : model === models.kimi
                ? 27000
                : 10000;
      const budget =
        order.length === 1 ? remaining : Math.min(remaining, limit);
      attempts.push(model);
      try {
        const response = await request(endpoint, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(budget),
          ]),
          headers: {
            Authorization: "Bearer " + token,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model,
            messages: params.messages,
            ...(model === models.kimi && { reasoning_effort: "low" }),
            temperature: params.temperature ?? 0.2,
            ...(groq
              ? {
                  max_completion_tokens: params.maxTokens ?? 2048,
                  reasoning_effort: "low",
                }
              : { max_tokens: params.maxTokens ?? 2048 }),
            ...((params.json || planning) && {
              response_format: { type: "json_object" },
            }),
            ...((model === models.ultra || model === models.lightning) && {
              chat_template_kwargs: { enable_thinking: false },
            }),
          }),
        });
        if (!response.ok) {
          await response.body?.cancel();
          throw Object.assign(Error("HTTP " + response.status), {
            status: response.status,
            headers: response.headers,
          });
        }
        const data = await response.json().catch((error: unknown) => {
          if (error instanceof SyntaxError)
            throw Object.assign(Error("Invalid model response"), {
              status: 502,
            });
          throw error;
        });
        const first = data?.choices?.[0];
        const content = first?.message?.content;
        if (
          typeof content !== "string" ||
          !content.trim() ||
          first.finish_reason !== "stop"
        )
          throw Object.assign(Error("Incomplete response"), { status: 502 });
        if (params.json || planning) {
          try {
            const parsed = JSON.parse(content);
            if (task === "copilot" && params.json) {
              // The video room permits empty follow_ups on greetings. Its
              // parser checks evidence against the original transcript.
              const meet = params.messages.some(
                (m) =>
                  m.role === "system" &&
                  typeof m.content === "string" &&
                  m.content.includes('"follow_ups"'),
              );
              const items = meet ? parsed?.follow_ups : parsed?.suggestions;
              if (
                !Array.isArray(items) ||
                (!meet && !items.length) ||
                items.some(
                  (item: { question?: unknown }) =>
                    typeof item?.question !== "string" || !item.question.trim(),
                )
              )
                throw Error("Incomplete suggestions");
            }
            if (
              planning &&
              (typeof parsed?.title !== "string" ||
                !parsed.title.trim() ||
                !Array.isArray(parsed.questions) ||
                !parsed.questions.length ||
                parsed.questions.some(
                  (q: { text?: unknown }) =>
                    typeof q?.text !== "string" || !q.text.trim(),
                ))
            )
              throw Error("Incomplete plan");
          } catch {
            throw Object.assign(Error("Invalid JSON"), { status: 502 });
          }
        }
        const result: LLMResponse = {
          content,
          finishReason: first.finish_reason,
        };
        return { model, attempts, failures, result };
      } catch (error) {
        if (controller.signal.aborted) return;
        failures.push(
          error instanceof Error && /^HTTP [0-9]+$/.test(error.message)
            ? error.message
            : error instanceof Error
              ? error.name
              : "failed",
        );
        // A rate limit can apply to the entire credential. Avoid probing siblings.
        if (!override && (error as { status?: number } | null)?.status === 429)
          cooldown.record(provider, error);
        if (
          planning &&
          error instanceof Error &&
          error.name === "TimeoutError" &&
          !groq
        ) {
          // A large plan can exceed its budget while short conversational turns remain healthy.
          planningCooldown.record(model, {
            status: 503,
            headers: new Headers({ "Retry-After": "60" }),
          });
          return;
        }
        if (!cooldown.record(model, error) || order.length === 1) throw error;
      }
    };
    // Only start a backup after the delay or an eligible failure.
    const racePair = async (
      primary: Target,
      secondary: Target,
      waitMs: number,
    ) => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const first = attempt(primary);
      const delay = new Promise<void>((resolve) => {
        timer = setTimeout(resolve, waitMs);
      });
      try {
        const early = await Promise.race([first, delay]);
        if (early) return early;
      } finally {
        clearTimeout(timer);
      }
      const second = attempt(secondary);
      const winner = await Promise.race([first, second]);
      if (winner) return winner;
      const [primaryResult, secondaryResult] = await Promise.all([
        first,
        second,
      ]);
      return primaryResult ?? secondaryResult;
    };
    try {
      let remainingModels = order;
      if (realtime && !override) {
        const live = await racePair(models.lightning, models.ultra, 800);
        if (live) return live;
        remainingModels = backups;
      } else if (
        !override &&
        primary === planningModels &&
        !planning &&
        backups.length === 1 &&
        backups[0] === groqModel
      ) {
        const result = await attempt(models.ultra);
        if (result) return result;
        const backup = await racePair(models.kimi, groqModel, 2000);
        if (backup) return backup;
        remainingModels = [];
      }
      for (const model of remainingModels) {
        const output = await attempt(model);
        if (output) return output;
      }
    } finally {
      controller.abort();
    }
    throw Error("Trial chain unavailable " + failures.join(", "));
  };
}
