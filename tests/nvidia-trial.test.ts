import { test } from "node:test";
import assert from "node:assert/strict";
import { models, trialRouter } from "../src/lib/ai/nvidia-trial";
import { ModelCooldowns } from "../src/lib/ai/model-cooldowns";

const params = { messages: [{ role: "user" as const, content: "synthetic" }] };
const ok = () =>
  Response.json({
    choices: [{ message: { content: "Question?" }, finish_reason: "stop" }],
  });

for (const status of [429, 503]) {
  test("switches and skips cooling model " + status, async () => {
    let calls = 0;
    const run = trialRouter(
      "test",
      async (_, init) => {
        assert.equal(init?.redirect, "error");
        return ++calls === 1 ? new Response(null, { status }) : ok();
      },
      { groq: "Q" },
    );
    assert.deepEqual((await run("copilot", params)).attempts, [
      models.lightning,
      status === 429 ? "openai/gpt-oss-120b" : models.ultra,
    ]);
    assert.deepEqual((await run("copilot", params)).attempts, [
      status === 429 ? "openai/gpt-oss-120b" : models.ultra,
    ]);
  });
}
test("respects retry-after and recovers", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 10000 });
  const c = new ModelCooldowns();
  c.record(
    "model",
    new Response(null, { status: 429, headers: { "Retry-After": "20" } }),
  );
  t.mock.timers.tick(19999);
  assert.equal(c.available("model"), false);
  t.mock.timers.tick(1);
  assert.equal(c.available("model"), true);
});
test("reject invalid credentials without retry", async () => {
  let calls = 0;
  const run = trialRouter("test", async () => {
    calls++;
    return new Response(null, { status: 401 });
  });
  await assert.rejects(run("report", params), /401/);
  assert.equal(calls, 1);
});
test("all rate limited stops at chain boundary", async () => {
  let calls = 0;
  const run = trialRouter("test", async () => {
    calls++;
    return new Response(null, { status: 429 });
  });
  await assert.rejects(run("practice", params));
  await assert.rejects(run("practice", params));
  assert.equal(calls, 1);
});
test("practice stream never appends a different model after visible output", async (t) => {
  const { getProvider } = await import("../src/lib/ai/registry");
  const { streamGeneratorWithFallback } = await import(
    "../src/lib/ai/generator-run"
  );
  const old = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "fake";
  t.after(() => {
    if (old === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = old;
  });
  t.mock.method(getProvider("openai"), "streamResponse", async function* () {
    yield "partial";
    throw new Error("interrupted");
  });
  const other = t.mock.method(
    getProvider("gemini"),
    "streamResponse",
    async function* () {
      yield "unexpected";
    },
  );
  const stream = streamGeneratorWithFallback({ ...params, model: "gpt-4o" });
  assert.equal((await stream.next()).value, "partial");
  await assert.rejects(stream.next(), /interrupted/);
  assert.equal(other.mock.callCount(), 0);
});

test("quota handoff isolates three credentials and skips cooling accounts across tasks", async () => {
  const seen: string[] = [];
  const run = trialRouter(
    "N",
    async (url, init) => {
      const host = new URL(String(url)).hostname;
      const token = new Headers(init?.headers).get("authorization");
      seen.push(host + " " + token);
      assert.equal(init?.redirect, "error");
      assert.deepEqual(
        JSON.parse(String(init?.body)).messages,
        params.messages,
      );
      return token === "Bearer Q" ? ok() : new Response(null, { status: 429 });
    },
    { groq: "Q", gemini: "G" },
  );
  assert.equal((await run("copilot", params)).model, "openai/gpt-oss-120b");
  assert.deepEqual((await run("report", params)).attempts, [
    "openai/gpt-oss-120b",
  ]);
  assert.deepEqual(seen, [
    "integrate.api.nvidia.com Bearer N",
    "generativelanguage.googleapis.com Bearer G",
    "api.groq.com Bearer Q",
    "api.groq.com Bearer Q",
  ]);
});
test("switch after a timeout then recover primary", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  let calls = 0;
  const run = trialRouter(
    "N",
    async () => {
      if (calls++ < 1) throw new DOMException("timeout", "TimeoutError");
      return ok();
    },
    { groq: "Q" },
  );
  assert.equal((await run("practice", params)).model, models.ultra);
  t.mock.timers.tick(5100);
  assert.equal((await run("practice", params)).model, models.lightning);
});
test("all accounts exhausted stop without retrying NVIDIA siblings", async () => {
  let calls = 0;
  const run = trialRouter(
    "N",
    async () => {
      calls++;
      return new Response(null, { status: 429 });
    },
    { groq: "Q", gemini: "G" },
  );
  await assert.rejects(run("resume", params), /429/);
  await assert.rejects(run("plan", params));
  assert.equal(calls, 3);
});
test("no provider switch on bad request, forbidden or stream", async () => {
  for (const status of [400, 401, 403]) {
    let calls = 0;
    const run = trialRouter(
      "N",
      async () => {
        calls++;
        return new Response(null, { status });
      },
      { groq: "Q", gemini: "G" },
    );
    await assert.rejects(run("plan", { ...params, stream: true }));
    await assert.rejects(run("plan", params), new RegExp(String(status)));
    assert.equal(calls, 1);
  }
});
test("skips absent Groq and does not share cooldown between routers", async () => {
  const request: typeof fetch = async (url) =>
    String(url).includes("nvidia") ? new Response(null, { status: 503 }) : ok();
  const run = trialRouter("N", request, { gemini: "G" });
  assert.equal(
    (await run("interviewer", params)).model,
    "gemini-3.1-flash-lite",
  );
  assert.equal(
    (await trialRouter("other", async () => ok())("interviewer", params)).model,
    models.lightning,
  );
});
test("Groq stays last on every task when NVIDIA and Gemini fail", async () => {
  const { routes, groqModel, geminiModel } = await import(
    "../src/lib/ai/nvidia-trial"
  );
  for (const task of Object.keys(routes) as Array<keyof typeof routes>) {
    const run = trialRouter(
      "N",
      async (url) =>
        String(url).includes("api.groq.com")
          ? task === "generation"
            ? validPlan()
            : ok()
          : new Response(null, { status: 503 }),
      { groq: "Q", gemini: "G" },
    );
    assert.deepEqual((await run(task, params)).attempts, [
      ...routes[task],
      geminiModel,
      groqModel,
    ]);
  }
});

test("malformed upstream output falls through before any output reaches the user", async () => {
  for (const body of [
    "invalid",
    JSON.stringify({
      choices: [{ message: { content: "not JSON" }, finish_reason: "stop" }],
    }),
  ]) {
    const run = trialRouter(
      "N",
      async (url) =>
        String(url).includes("nvidia")
          ? new Response(body)
          : Response.json({
              choices: [
                { message: { content: '{"ok":true}' }, finish_reason: "stop" },
              ],
            }),
      { groq: "Q" },
    );
    assert.equal(
      (await run("interviewer", { ...params, json: true })).model,
      "openai/gpt-oss-120b",
    );
  }
});

function validPlan() {
  return Response.json({
    choices: [
      {
        message: {
          content: JSON.stringify({
            title: "Engineering",
            questions: [{ text: "Why?" }],
          }),
        },
        finish_reason: "stop",
      },
    ],
  });
}
test("plan timeout cools only the plan route and leaves time for Groq", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  const budgets: number[] = [];
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    budgets.push(ms);
    return new AbortController().signal;
  });
  let calls = 0;
  const run = trialRouter(
    "N",
    async () => {
      if (calls++ === 0) {
        t.mock.timers.tick(6500);
        throw new DOMException("slow", "TimeoutError");
      }
      return validPlan();
    },
    { groq: "Q" },
  );
  const first = await run("generation", params);
  assert.deepEqual(first.attempts, [models.ultra, models.kimi]);
  assert.deepEqual(budgets, [6500, 5500]);
  assert.equal((await run("generation", params)).model, models.kimi);
  assert.equal((await run("copilot", params)).model, models.lightning);
  t.mock.timers.tick(60001);
  assert.equal((await run("generation", params)).model, models.ultra);
});
test("invalid plan advances once without exposing partial content", async () => {
  const run = trialRouter(
    "N",
    async (url) => (String(url).includes("nvidia") ? ok() : validPlan()),
    { groq: "Q" },
  );
  assert.equal((await run("generation", params)).model, "openai/gpt-oss-120b");
});
test("a slow live answer starts Ultra after 800ms and cancels the losing request", async () => {
  let cancelled = false;
  const start = performance.now();
  const run = trialRouter("N", async (_, init) => {
    if (JSON.parse(String(init?.body)).model === models.lightning) {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () => {
          cancelled = true;
          reject(new DOMException("lost", "AbortError"));
        });
      });
    }
    assert.ok(performance.now() - start >= 790);
    return ok();
  });
  const result = await run("interviewer", params);
  assert.equal(result.model, models.ultra);
  assert.equal(cancelled, true);
  assert.deepEqual(result.failures, []);
});

test("invalid structured suggestions trigger a validated replacement", async () => {
  const run = trialRouter("N", async (_, init) =>
    Response.json({
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: JSON.stringify(
              JSON.parse(String(init?.body)).model === models.lightning
                ? { suggestions: [] }
                : { suggestions: [{ question: "Which baseline?" }] },
            ),
          },
        },
      ],
    }),
  );
  assert.equal(
    (await run("copilot", { ...params, json: true })).model,
    models.ultra,
  );
});
test("Meet accepts an empty follow-up list for a greeting", async () => {
  const run = trialRouter("N", async () =>
    Response.json({
      choices: [
        { finish_reason: "stop", message: { content: '{"follow_ups":[]}' } },
      ],
    }),
  );
  const reply = await run("copilot", {
    json: true,
    messages: [{ role: "system", content: 'Return JSON {"follow_ups":[]}' }],
  });
  assert.deepEqual(reply.attempts, [models.lightning]);
});

test("slow Kimi after Ultra failure does not block resume processing", async () => {
  const run = trialRouter(
    "N",
    async (_, init) => {
      const model = JSON.parse(String(init?.body)).model;
      if (model === models.ultra) return new Response(null, { status: 503 });
      if (model === models.kimi)
        return new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("lost", "AbortError")),
          ),
        );
      return ok();
    },
    { groq: "Q" },
  );
  const reply = await run("resume", params);
  assert.deepEqual(reply.attempts, [
    models.ultra,
    models.kimi,
    "openai/gpt-oss-120b",
  ]);
  assert.equal(reply.model, "openai/gpt-oss-120b");
});
