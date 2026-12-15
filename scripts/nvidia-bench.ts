import { readFileSync } from "node:fs";
import { models, trialRouter } from "../src/lib/ai/nvidia-trial";

const fixture =
  "Fictional junior search engineer interview. Role requires retrieval and measurement. Candidate: I compared keyword search and embeddings on fifty library queries. Embeddings found the right book in the first five results forty times. I haven't measured latency.";
async function main() {
  if (process.argv[2] !== "--synthetic") throw Error("Synthetic only");
  const credential = readFileSync(0, "utf8").trim();
  const groq =
    process.env.GROQ_API_KEY ||
    (process.env.OPENAI_BASE_URL === "https://api.groq.com/openai/v1"
      ? process.env.OPENAI_API_KEY
      : undefined);
  const gemini = process.env.GEMINI_API_KEY;
  const run = trialRouter(credential, fetch, { groq, gemini });
  if (process.argv.includes("--handoff")) {
    if (!groq) throw Error("No Groq credential");
    if (!gemini) console.log("Gemini skipped: no local credential");
    for (const target of ["nvidia", ...(gemini ? ["gemini"] : []), "groq"]) {
      const router = trialRouter(
        credential,
        async (url, init) => {
          const host = new URL(String(url)).hostname;
          if (
            (target !== "nvidia" && host === "integrate.api.nvidia.com") ||
            (target === "groq" && host === "generativelanguage.googleapis.com")
          )
            return new Response(null, { status: 429 });
          return fetch(url, init);
        },
        { groq, gemini },
      );
      const start = performance.now();
      try {
        const output = await router("copilot", {
          messages: [
            {
              role: "user",
              content:
                fixture +
                " Ask one short question about the missing baseline. Output only a question.",
            },
          ],
        });
        console.log(
          "Forced handoff target",
          target,
          output.attempts,
          output.failures,
          Math.round(performance.now() - start),
          JSON.stringify(output.result.content.slice(0, 200)),
        );
        if (
          !output.result.content.trim().endsWith("?") ||
          output.attempts.length !==
            ["nvidia", ...(gemini ? ["gemini"] : []), "groq"].indexOf(target) +
              1
        )
          process.exitCode = 1;
      } catch (e) {
        console.log(
          target,
          e instanceof Error &&
            /^(Trial chain unavailable|HTTP )/.test(e.message)
            ? e.message
            : "failed",
        );
        process.exitCode = 1;
      }
    }
    return;
  }
  if (process.argv.includes("--glm")) {
    const start = performance.now();
    try {
      const response = await fetch(
        "https://integrate.api.nvidia.com/v1/chat/completions",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(120000),
          headers: {
            Authorization: "Bearer " + credential,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: models.flash,
            messages: [
              { role: "user", content: "Reply with the single word ready." },
            ],
            stream: true,
            max_tokens: 64,
            chat_template_kwargs: { enable_thinking: false },
          }),
        },
      );
      console.log(
        "headers",
        response.status,
        Math.round(performance.now() - start),
      );
      if (!response.ok || !response.body) throw Error();
      const reader = response.body.getReader();
      let body = "";
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        body += new TextDecoder().decode(part.value);
        if (body.includes('"choices"')) {
          console.log(
            "first event",
            Math.round(performance.now() - start),
            "stream received",
          );
          await reader.cancel();
          return;
        }
      }
      throw Error();
    } catch (e) {
      console.log(
        "probe",
        Math.round(performance.now() - start),
        e instanceof Error ? e.name : "failed",
      );
      process.exitCode = 1;
    }
    return;
  }
  if (process.argv.includes("--diagnose")) {
    const key = credential;
    await Promise.all(
      [models.kimi, models.mistral, models.flash].map(async (model) => {
        for (const short of [false, true]) {
          const start = performance.now();
          try {
            const r = await fetch(
              "https://integrate.api.nvidia.com/v1/chat/completions",
              {
                method: "POST",
                redirect: "error",
                signal: AbortSignal.timeout(95000),
                headers: {
                  Authorization: "Bearer " + key,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  model,
                  messages: [
                    {
                      role: "user",
                      content: short
                        ? "Reply with the single word ready."
                        : fixture +
                          " Return only JSON with a short followup question (followup), one missing piece of evidence (gap) and an exact short candidate quote (quote).",
                    },
                  ],
                  temperature: 0.2,
                  max_tokens: short ? 256 : 2048,
                }),
              },
            );
            const headersMs = Math.round(performance.now() - start);
            const body = await r.text();
            const parsed = (() => {
              try {
                return JSON.parse(body);
              } catch {
                return null;
              }
            })();
            console.log(
              model,
              short ? "probe" : "fixture",
              r.status,
              headersMs,
              Math.round(performance.now() - start),
              r.headers.get("retry-after"),
              parsed?.choices?.[0]?.finish_reason,
              parsed?.usage?.completion_tokens,
              r.ok
                ? parsed?.choices?.[0]?.message?.content?.slice(0, 220)
                : "HTTP failure",
            );
            if (r.ok) break;
            process.exitCode = 1;
            if ([401, 403, 429].includes(r.status)) break;
          } catch (e) {
            process.exitCode = 1;
            console.log(
              model,
              Math.round(performance.now() - start),
              e instanceof Error ? e.name : "failed",
            );
          }
        }
      }),
    );
    return;
  }
  if (process.argv.includes("--route")) {
    for (const task of ["interviewer", "copilot", "report"] as const) {
      const start = performance.now();
      try {
        const output = await run(task, {
          messages: [
            {
              role: "user",
              content:
                fixture +
                (task === "report"
                  ? " Describe the evidence and one unanswered question in two sentences."
                  : " Ask one short follow-up question about how the candidate evaluated retrieval. Return only the question."),
            },
          ],
        });
        console.log(
          task,
          output.attempts,
          output.failures,
          Math.round(performance.now() - start),
          "ms",
          JSON.stringify(output.result.content.slice(0, 450)),
        );
      } catch (e) {
        console.log(
          task,
          e instanceof Error &&
            /^(Trial chain unavailable|HTTP )/.test(e.message)
            ? e.message
            : "failed",
        );
        process.exitCode = 1;
      }
    }
    return;
  }
  for (const model of Object.values(models)) {
    const start = performance.now();
    try {
      const { result } = await run(
        "report",
        {
          messages: [
            {
              role: "user",
              content:
                fixture +
                " Return only JSON with a short followup question (followup), one missing piece of evidence (gap) and an exact short candidate quote (quote).",
            },
          ],
          maxTokens: 2048,
        },
        [model],
      );
      const parsed = JSON.parse(
        result.content.replace(/^```(?:json)?\s*|\s*```$/g, ""),
      );
      if (
        !parsed.quote ||
        !fixture.split("Candidate: ")[1].includes(parsed.quote) ||
        !parsed.followup?.endsWith("?") ||
        !parsed.gap
      )
        throw Error("Invalid evidence");
      console.log(
        model,
        Math.round(performance.now() - start),
        "ms",
        JSON.stringify(parsed),
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      console.log(
        model,
        /^(HTTP \d+|Incomplete response|Invalid evidence)$/.test(msg)
          ? msg
          : e instanceof Error
            ? e.name
            : "Request failed",
      );
      process.exitCode = 1;
      if (/^HTTP 40[13]$/.test(msg)) break;
    }
  }
}
main().catch(() => {
  process.exitCode = 1;
});
