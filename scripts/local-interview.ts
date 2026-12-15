import { wave, kokoroWave } from "./local-wave";
import { KokoroTTS } from "kokoro-js";
import { resolve } from "node:path";
import { homedir } from "node:os";
import { spawn, execFile } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { WebSocket } from "ws";
import { issueVoiceRelayTicket } from "../src/lib/voice/server-relay-ticket";
import { trialRouter, routes } from "../src/lib/ai/nvidia-trial";
import type { LLMProvider } from "../src/lib/ai/types";
import {
  analyzeJD,
  parseResumeText,
  computeFitScore,
  generateCopilotQuestions,
  evaluateInterview,
} from "../src/lib/interviewer-ai";
import { buildPrepFollowUpPrompt } from "../src/lib/ai/prompts/prep";
import { groqConfig } from "../server/groq-config";

const title = "Junior AI engineer intern";
const jd =
  "Build library search features with Python. Evaluate retrieval quality on a labeled test set. Compare keyword and vector retrieval, measure latency, document trade-offs.";
const resume =
  "Fictional computer science student. Built a Python library search prototype using embeddings. Compared keyword and vector retrieval on fifty queries.";
const question = "Tell me about a search project and how you tested it.";
const folder = "build/local-interview/" + Date.now();
const events: string[] = [];
function note(value: string) {
  events.push(value);
  console.log(value);
}
const env: NodeJS.ProcessEnv = {
  NODE_ENV: "development",
  PATH: process.env.PATH,
  SystemRoot: process.env.SystemRoot,
  TEMP: process.env.TEMP,
  HOME: process.env.HOME,
  USERPROFILE: process.env.USERPROFILE,
};
const py =
  process.platform === "win32"
    ? "build/nvidia-qa/Scripts/python.exe"
    : "build/nvidia-qa/bin/python";
function speech(key: string, action: string, data = "") {
  return new Promise<Buffer>((resolve, reject) => {
    const child = execFile(
      py,
      ["scripts/local-speech.py"],
      {
        env,
        timeout: action === "tts" ? 4000 : 45000,
        encoding: "buffer",
        maxBuffer: 8000000,
      },
      (err, out) => (err ? reject(Error(action)) : resolve(out)),
    );
    child.stdin?.on("error", () => reject(Error(action)));
    child.stdin?.end(JSON.stringify({ key, action, data }));
  });
}
function saveWave(name: string, pcm: Buffer, rate: number) {
  writeFileSync(folder + "/" + name + ".wav", wave(pcm, rate));
}
async function main() {
  if (
    process.argv[2] !== "--synthetic" ||
    process.env.NODE_ENV === "production"
  )
    throw Error("Local fixtures only");
  const dashboard = process.argv[3] === "--dashboard";
  const key = readFileSync(0, "utf8").trim();
  const { apiKey: groq, baseUrl } = groqConfig();
  if (!groq || baseUrl !== "https://api.groq.com/openai/v1")
    throw Error("Local Groq key required");
  const run = trialRouter(key, fetch, {
    groq,
    gemini: process.env.GEMINI_API_KEY,
  });
  function provider(task: keyof typeof routes): LLMProvider {
    return {
      id: "local",
      name: "Local",
      models: [],
      defaultModel: routes[task][0],
      async generateResponse(params) {
        const started = performance.now();
        const output = await run(task, {
          ...params,
          json: task !== "practice",
        });
        note(
          task +
            " " +
            output.attempts.join(" -> ") +
            " " +
            output.failures.join(" ") +
            " winner " +
            output.model +
            " " +
            Math.round(performance.now() - started) +
            "ms",
        );
        return output.result;
      },
      async *streamResponse(params) {
        yield (await this.generateResponse(params)).content;
      },
    };
  }
  const secret = randomBytes(32).toString("hex");
  const gatewayKey = randomBytes(32).toString("hex");
  const kokoro = KokoroTTS.from_pretrained(
    resolve("public/kvoice").replaceAll("\\", "/"),
    { dtype: "q8", device: "cpu" },
  ).catch(() => null);
  const gateway = createServer(async (req, res) => {
    if (
      req.headers.origin ||
      req.method !== "POST" ||
      req.headers.authorization !== "Bearer " + gatewayKey
    ) {
      res.writeHead(403).end();
      return;
    }
    try {
      const request = new Request("http://localhost/", {
        method: "POST",
        headers: { "content-type": req.headers["content-type"] || "" },
        body: await (async () => {
          const chunks: Buffer[] = [];
          let bytes = 0;
          for await (const part of req) {
            bytes += part.length;
            if (bytes > 13 * 1024 * 1024) throw Error("Oversize request");
            chunks.push(part);
          }
          return new Uint8Array(Buffer.concat(chunks));
        })(),
      });
      if (req.url?.startsWith("/tasks/")) {
        const task = req.url.slice(7);
        if (!Object.hasOwn(routes, task)) throw Error("Unknown task");
        const params = await request.json();
        const started = performance.now();
        const output = await run(task as keyof typeof routes, params);
        console.log(
          task,
          output.attempts.join(" -> "),
          output.failures.join(" ") +
            " winner " +
            output.model +
            " " +
            Math.round(performance.now() - started) +
            "ms",
        );
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(output.result));
        return;
      }
      if (req.url === "/chat/completions") {
        const params = await request.json();
        const result = await provider("interviewer").generateResponse({
          messages: params.messages,
          maxTokens: 900,
        });
        res.end(JSON.stringify({ choices: [{ message: result }] }));
        return;
      }
      let speechText: string | undefined;
      if (req.url === "/audio/speech") {
        const { input } = await request.clone().json();
        try {
          const wav = await speech(key, "tts", input);
          note("TTS Magpie");
          res.end(wav);
          return;
        } catch {
          speechText = input;
          note("Magpie unavailable, retrying Orpheus");
        }
      } else if (req.url === "/audio/transcriptions") {
        const file = (await request.clone().formData()).get("file") as File;
        try {
          const text = (
            await speech(
              key,
              "asr",
              Buffer.from(await file.arrayBuffer()).toString("base64"),
            )
          )
            .toString()
            .trim();
          note("ASR Nemotron");
          res.end(JSON.stringify({ text }));
          return;
        } catch {
          note("ASR unavailable, retrying Whisper");
        }
      } else {
        res.writeHead(404).end();
        return;
      }
      const upstream = await fetch(baseUrl + req.url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(speechText ? 3500 : 9000),
        headers: {
          Authorization: "Bearer " + groq,
          "Content-Type": req.headers["content-type"]!,
        },
        body: await request.arrayBuffer(),
      }).catch(() => null);
      if (speechText && !upstream?.ok) {
        await upstream?.body?.cancel();
        note("Orpheus unavailable, using local Kokoro");
        const local = await kokoro;
        if (!local) throw Error("Kokoro unavailable");
        const voice = await local.generate(speechText, { voice: "af_heart" });
        res.end(kokoroWave(voice.audio));
        return;
      }
      if (!upstream) throw Error("Speech request failed");
      res
        .writeHead(upstream.status)
        .end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      console.warn("Local request failed");
      res.writeHead(502).end();
    }
  });

  mkdirSync(folder, { recursive: true });
  gateway.listen(0, "127.0.0.1");
  await once(gateway, "listening");
  const address = gateway.address();
  if (!address || typeof address === "string") throw Error();
  if (dashboard) {
    const owner = process.argv[4];
    if (!/^[a-f0-9-]{36}$/.test(owner)) {
      gateway.close();
      throw Error("Expected synthetic owner");
    }
    writeFileSync(
      resolve(homedir(), ".antifirm-local-trial.json"),
      JSON.stringify({
        owner,
        token: gatewayKey,
        port: address.port,
        expires: Date.now() + 86400000,
      }),
      { mode: 0o600 },
    );
    setTimeout(() => gateway.close(), 86400000).unref();
    console.log("Local synthetic dashboard routing ready");
    return;
  }
  const candidate = await speech(key, "candidate").catch((error) => {
    gateway.close();
    throw error;
  });
  const relay = spawn(
    process.execPath,
    ["--import", "tsx", "server/groq-voice-relay.ts"],
    {
      env: {
        ...env,
        PORT: "0",
        GROQ_BASE_URL: "http://127.0.0.1:" + address.port,
        GROQ_API_KEY: gatewayKey,
        VOICE_RELAY_SECRET: secret,
        GROQ_VOICE_ALLOWED_ORIGINS: "http://localhost:3000",
        NODE_ENV: "development",
        ENABLE_VOICE_RELAY_ADMISSION: "0",
      },
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  let ws: WebSocket | undefined;
  let answer = "";
  const conversation: string[] = [];
  const followAnswer =
    "I would label relevance first, then compare the two systems using the same queries and record p95 latency.";
  let followed = false;
  try {
    const port = await new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("startup")), 12000);
      relay.stdout.on("data", (chunk) => {
        const m = String(chunk).match(/listening on port (\d+)/);
        if (m) {
          clearTimeout(timer);
          resolve(m[1]);
        }
      });
    });
    ws = new WebSocket("ws://127.0.0.1:" + port, {
      origin: "http://localhost:3000",
    });
    let turns = 0,
      complete = false;
    const audio: Buffer[] = [];
    ws.on("message", (raw, binary) => {
      if (binary) {
        audio.push(Buffer.from(raw as Buffer));
        return;
      }
      const msg = JSON.parse(raw.toString());
      if (msg.type === "tts_ended") turns++;
      if (msg.type === "tts_text") conversation.push(msg.data.text);
      if (msg.type === "asr_ended") answer = msg.text;
      if (msg.type === "interview_complete") complete = true;
    });
    const wait = async (test: () => boolean) => {
      const start = Date.now();
      while (!test()) {
        if (Date.now() - start > 40000) throw Error("relay timeout");
        await new Promise((r) => setTimeout(r, 50));
      }
    };
    await once(ws, "open");
    const context = {
      title,
      objective: jd,
      aiName: "Tiya",
      aiTone: "Friendly",
      language: "en",
      followUpDepth: "LIGHT",
      questions: [{ text: question, order: 0 }],
    };
    ws.send(
      JSON.stringify({
        type: "init",
        relayTicket: issueVoiceRelayTicket(
          "synthetic",
          "interview",
          secret,
          context,
        ),
      }),
    );
    await wait(() => turns === 1);
    ws.send(
      JSON.stringify({ type: "text_input", content: "Doing well, thanks." }),
    );
    await wait(() => turns === 2);
    ws.send(JSON.stringify({ type: "text_input", content: resume }));
    await wait(() => turns === 3);
    for (let i = 0; i < candidate.length; i += 16384)
      ws.send(candidate.subarray(i, i + 16384));
    await wait(() => turns >= 4 || complete);
    if (!answer) throw Error("No transcription");
    note("Transcript " + answer);
    if (!complete) {
      followed = true;
      ws.send(JSON.stringify({ type: "text_input", content: followAnswer }));
      await wait(() => complete);
    }
    note("Completed voice turns " + turns + " audio " + audio.length);
    if (audio.length !== turns || !turns) throw Error("Missing audio");
    saveWave("interviewer", Buffer.concat(audio), 24000);
    saveWave("candidate", candidate, 16000);
  } finally {
    ws?.terminate();
    relay.kill();
    gateway.closeAllConnections();
    gateway.close();
  }
  const { rubric } = await analyzeJD(provider("plan"), jd, title);
  const parsed = await parseResumeText(provider("resume"), resume);
  const fit = await computeFitScore(provider("resume"), parsed, rubric, {
    skills: 60,
    experience: 40,
  });
  const firstAnswer = "Interviewer: " + question + "\nCandidate: " + answer;
  const transcript = [
    "Interviewer: " + conversation[0],
    "Candidate: Doing well, thanks.",
    "Interviewer: " + conversation[1],
    "Candidate: " + resume,
    firstAnswer,
    "Interviewer: " + conversation[3],
    ...(followed
      ? ["Candidate: " + followAnswer, "Interviewer: " + conversation[4]]
      : []),
  ].join("\n");
  const suggestions = await generateCopilotQuestions(
    provider("copilot"),
    "Technical",
    rubric.role_category,
    { ...rubric },
    { ...parsed },
    transcript.split(firstAnswer)[0] + firstAnswer,
  );
  const messages = buildPrepFollowUpPrompt({
    interview: {
      title,
      language: "en",
      jobDescription: jd,
      resumeText: resume,
    },
    question: { text: question },
    initialAnswer: answer,
    initialFeedbackSummary: "",
    priorTurns: [],
    remainingTurns: 1,
  });
  const practice = (await provider("practice").generateResponse({ messages }))
    .content;
  const report = await evaluateInterview(
    provider("report"),
    { ...rubric },
    { ...parsed },
    [],
    transcript,
  );
  const path = folder + "/report.json";
  writeFileSync(
    path,
    JSON.stringify(
      {
        synthetic: true,
        events,
        conversation,
        transcript,
        rubric,
        parsed,
        fit,
        suggestions,
        practice,
        report,
      },
      null,
      2,
    ),
  );
  const saved = JSON.parse(readFileSync(path, "utf8"));
  if (
    !saved.suggestions.length ||
    !saved.practice ||
    saved.report.technical_domain_knowledge.score === null
  )
    throw Error("Missing results");
  note("Reopened " + path);
  await import("./local-report");
}
main().catch((e) => {
  console.error(
    "Local run failed",
    e.name,
    /^(HTTP [0-9]+|Missing results|No transcription|Missing audio|relay timeout|startup|candidate|Trial chain unavailable.*)$/.test(
      e.message,
    )
      ? e.message
      : "",
  );
  process.exitCode = 1;
});
