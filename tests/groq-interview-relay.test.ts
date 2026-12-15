import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { WebSocket } from "ws";
import { issueVoiceRelayTicket } from "../src/lib/voice/server-relay-ticket";

import { SpeechLimited } from "../server/interview-speech";

test("speech cooldown accepts seconds, dates and missing Retry-After", () => {
  const now = Date.UTC(2026, 11, 14);
  assert.equal(new SpeechLimited("limit", "15", now).retryAt, now + 15000);
  assert.equal(new SpeechLimited("limit", new Date(now + 90000).toUTCString(), now).retryAt, now + 90000);
  for (const value of [null, "n/a", "0"]) {
    assert.equal(new SpeechLimited("limit", value, now).retryAt, now + 60000);
  }
});

for (const scenario of ["normal", "limited", "recovery"]) {
const limited = scenario !== "normal";
const recovers = scenario === "recovery";
test(recovers ? "Groq resumes on the next turn after Retry-After" : limited ? "Groq stops retrying exhausted speech quota and preserves every text turn" :
  "Groq relay transcribes, probes, advances in order, and signals completion", { timeout: 20_000 }, async (t) => {
  const decisions = [
    { action: "probe", speech: "Why did retries need idempotency keys?" },
    { action: "advance", speech: "Thank you. That concludes the interview." },
  ];
  const requests: Array<{ model: string; messages: { role: string; content: string }[] }> = [];
  let speechRequests = 0;
  let audioRequests = 0;
  const mock = createServer(async (req, res) => {
    const parts: Buffer[] = [];
    for await (const part of req) parts.push(part);
    const body = Buffer.concat(parts);
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/audio/speech") {
      speechRequests++;
      if (limited && speechRequests === 2) {
        res.writeHead(429, recovers ? { "Retry-After": "1" } : {}).end("{}");
        return;
      }
      const speech = JSON.parse(body.toString());
      assert.ok(speech.input.length <= 200);
      const wave = Buffer.alloc(48);
      wave.write("RIFF"); wave.writeUInt32LE(40, 4);
      wave.write("WAVEfmt ", 8); wave.writeUInt32LE(16, 16);
      wave.writeUInt16LE(1, 20); wave.writeUInt16LE(1, 22);
      wave.writeUInt32LE(24000, 24); wave.writeUInt16LE(16, 34);
      wave.write("data", 36); wave.writeUInt32LE(0xffffffff, 40);
      wave.writeInt16LE(1200, 44);
      res.setHeader("Content-Type", "audio/wav");
      res.end(wave);
      return;
    }
    if (req.url === "/audio/transcriptions") {
      audioRequests += 1;
      assert.ok(body.includes("RIFF"));
      assert.ok(body.includes('name="temperature"'));
      assert.ok(body.includes("API"));
      assert.ok(body.includes("whisper-large-v3-turbo"));
      res.end(JSON.stringify({ text: "I added safe retries to the payment worker." }));
      return;
    }
    assert.equal(req.url, "/chat/completions");
    const request = JSON.parse(body.toString());
    requests.push(request);
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(decisions.shift()) } }] }));
  });
  mock.listen(0, "127.0.0.1");
  await once(mock, "listening");
  t.after(() => mock.close());
  const address = mock.address();
  assert.ok(address && typeof address === "object");
  const relay = spawn(process.execPath, ["--import", "tsx", "server/groq-voice-relay.ts"], {
    env: {
      ...process.env,
      GROQ_API_KEY: "fixture",
      VOICE_RELAY_SECRET: "fixture-secret",
      GROQ_BASE_URL: `http://127.0.0.1:${address.port}`,
      GROQ_VOICE_RELAY_PORT: "0",
      GROQ_VOICE_ALLOWED_ORIGINS: "http://localhost:3000",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  t.after(() => relay.kill());
  relay.stderr?.pipe(process.stderr);
  const port = await new Promise<number>((resolve, reject) => {
    let output = "";
    relay.stdout?.on("data", (chunk) => {
      output += chunk;
      const match = output.match(/listening on port (\d+)/);
      if (match) resolve(Number(match[1]));
    });
    relay.once("exit", (code) => reject(new Error(`Relay exited with code ${code}`)));
  });
  const unauthenticated = new WebSocket(`ws://127.0.0.1:${port}`, { origin: "http://localhost:3000" });
  await once(unauthenticated, "open");
  unauthenticated.send(JSON.stringify({ type: "mic_test" }));
  const [closeCode] = await once(unauthenticated, "close");
  assert.equal(closeCode, 1008);

  const ws = new WebSocket(`ws://127.0.0.1:${port}`, { origin: "http://localhost:3000" });
  t.after(() => ws.terminate());
  const events: Array<{ type: string; questionIndex?: number; text?: string; data?: { text?: string; browserSpeech?: boolean } }> = [];
  let spokenTurns = 0;
  ws.on("message", (raw, binary) => {
    if (binary) {
      assert.deepEqual(raw, Buffer.from([176, 4, 0, 0]));
      spokenTurns++;
    } else events.push(JSON.parse(raw.toString()));
  });
  async function until(predicate: () => boolean) {
    const end = Date.now() + 7000;
    while (!predicate() && Date.now() < end) await new Promise(resolve => setTimeout(resolve, 20));
    assert.ok(predicate(), JSON.stringify(events));
  }

  await once(ws, "open");
  const context = {
    title: "Payments Platform Engineer", objective: "Assess safe payment retries and observability",
    aiName: "Interviewer", aiTone: "PROFESSIONAL", language: "en", followUpDepth: "LIGHT",
    questions: [
      { text: "Tell me how you handled a failing payment API worker.", order: 0 },
      { text: "Which signals would you monitor?", options: [{ label: "Latency", value: "latency" }], order: 1 },
    ],
  };
  ws.send(JSON.stringify({
    type: "init", context: { startQuestionIndex: 1 },
    relayTicket: issueVoiceRelayTicket("test-session", "interview", "fixture-secret", { ...context, startQuestionIndex: 0 }),
  }));
  await until(() => events.some(event => event.data?.text === "Hi there! I'm Tiya, your AI interviewer. How are you doing today?"));
  assert.equal(events.some(event => event.data?.text?.includes("monitor")), false);

  assert.equal(events.some(event => event.data?.text?.includes("about yourself")), false);
  ws.send(JSON.stringify({ type: "text_input", content: "Doing well, thanks!" }));
  await until(() => events.some(event => event.data?.text === "Good to hear. Could you tell me a little about yourself?"));
  assert.equal(requests.length, 0);
  if (recovers) await new Promise(resolve => setTimeout(resolve, 1100));
  ws.send(JSON.stringify({ type: "text_input", content: "I work in payments." }));
  await until(() => events.some(event => event.data?.text === context.questions[0].text));
  const pcm = Buffer.alloc(8192);
  for (let i = 0; i < pcm.length; i += 2) pcm.writeInt16LE(800, i);
  ws.send(pcm);
  ws.send(pcm);
  await until(() => events.some(event => event.data?.text === "Why did retries need idempotency keys?"));
  assert.equal(audioRequests, 1);
  assert.equal(events.find(event => event.type === "asr_ended")?.text, "I added safe retries to the payment worker.");
  assert.ok(requests[0].messages[0].content.includes("safe payment retries and observability"));
  assert.equal(requests[0].messages.at(-1)?.content, "I added safe retries to the payment worker.");
  assert.equal(events.some(event => event.type === "question_change"), false);

  ws.send(JSON.stringify({ type: "text_input", content: "To avoid charging customers twice." }));
  await until(() => events.some(event => event.data?.text === "Which signals would you monitor? Latency"));
  assert.equal(events.find(event => event.type === "question_change")?.questionIndex, 1);
  assert.equal(requests.length, 1, "no model request after the follow-up limit");

  ws.send(JSON.stringify({ type: "text_input", content: "Payment failures, duplicate charge attempts and retry backlog." }));
  await until(() => events.some(event => event.type === "interview_complete"));
  assert.equal(requests.length, 2);
  assert.ok(requests[1].messages.at(-1)?.content.includes("retry backlog"));
  assert.deepEqual(events.slice(-3).map(event => event.type), ["tts_text", "tts_ended", "interview_complete"]);
  assert.equal(events.at(-3)?.data?.browserSpeech, false);
  assert.equal(spokenTurns, recovers ? 5 : limited ? 1 : 6);
  assert.equal(speechRequests, limited && !recovers ? 2 : 6);
  assert.equal(events.filter(e => e.type === "tts_text").length, 6);
  assert.equal(events.filter(e => e.type === "error").length, recovers ? 1 : limited ? 5 : 0);
});
}
