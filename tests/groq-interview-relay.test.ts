import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { WebSocket } from "ws";
import { issueVoiceRelayTicket } from "../src/lib/voice/server-relay-ticket";

import { SpeechLimited } from "../server/interview-speech";
import { SpeechTurn, speechSegments, transcribeAnswer, recognizeWithRetry, verifySpeech } from "../server/voice-segments";
import { unsupportedLatency, enoughTimeForQuestion, repeatedProbe } from "../server/interview-turns";

test("long answers preserve every sample and ordered text even if the second request finishes first", async () => {
  const audio = Buffer.alloc(32000 * 53, 1);
  audio.fill(0, 16 * 32000, 17 * 32000);
  const segments = speechSegments(audio);
  assert.deepEqual(Buffer.concat(segments), audio);
  assert.ok(segments.every(s => s.length <= 24 * 32000 && !(s.length % 2)));
  assert.ok(segments[0].length > 16 * 32000 && segments[0].length < 17 * 32000);
  let calls = 0;
  const result = await transcribeAnswer(audio, async () => {
    const index = calls++;
    if (!index) await new Promise(resolve => setTimeout(resolve, 15));
    return String(index);
  });
  assert.equal(result, segments.map((_,i) => i).join(" "));
  await assert.rejects(transcribeAnswer(audio, async part => part.byteOffset === audio.byteOffset ? "first" : ""));
  assert.equal(speechSegments(Buffer.alloc(64000)).length, 1);
});

test("incomplete long speech is retried once and withheld if the retry is still sparse",async()=>{
  const speech = Buffer.alloc(32000*16,3);
  const full = "I led a team of forty six people and took responsibility for the full annual infrastructure budget.";
  assert.equal(await verifySpeech(speech,"Sure. I'm Arjun. AI AI",async()=>full),full);
  await assert.rejects(verifySpeech(speech,"AI AI",async()=>"AI ".repeat(30)), /Incomplete/);
  const paused = Buffer.concat([speech.subarray(0,32000),Buffer.alloc(32000*10)]);
  assert.equal(await verifySpeech(paused,"Yes",async()=>assert.fail("a pause is not speech")),"Yes");
});

test("retry a transient speech failure once without retrying quota or cancellation", async () => {
  const abort = new AbortController();
  let calls=0;
  assert.equal(await recognizeWithRetry(async () => {
    if (!calls++) throw Error("fetch failed");
    return "recovered";
  },abort.signal), "recovered");
  assert.equal(calls,2);
  await assert.rejects(recognizeWithRetry(async () => {calls++;throw Error("Transcription service returned HTTP 429");},abort.signal));
  abort.abort();
  await assert.rejects(recognizeWithRetry(async () => {calls++;throw Error("fetch failed");},abort.signal));
  assert.equal(calls,4);
});

test("early voice preparation gets a prefix and one cumulative update while preserving all audio", async () => {
  const parts: Buffer[] = [];
  const drafts: string[] = [];
  const pcm = Buffer.alloc(32000 * 34, 1);
  const turn = new SpeechTurn(async part => {
    parts.push(part);
    return "part" + parts.length;
  }, prefix => drafts.push(prefix), update => drafts.push(update));
  for (const seconds of [16, 28]) {
    const audio = pcm.subarray(0,32000*seconds);
    turn.push([audio],audio.length);
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.deepEqual(drafts, ["part1","part1 part2"]);
  assert.equal(await turn.finish(pcm),"part1 part2 part3");
  assert.deepEqual(Buffer.concat(parts),pcm);
});

test("streamed recognition starts before silence and fails closed on a missing prefix", async () => {
  const pcm = Buffer.alloc(32000 * 40, 4);
  const parts:Buffer[] = [];
  const active = new SpeechTurn(async part => { parts.push(part); return "ok"; });
  const start = pcm.subarray(0, 32000 * 25);
  active.push([start], start.length);
  assert.equal(parts.length, 1);
  assert.equal(await active.finish(pcm), "ok ok");
  assert.deepEqual(Buffer.concat(parts),pcm);
  let n=0;
  const failed = new SpeechTurn(async () => { if (!n++) throw Error("unavailable"); return "tail"; });
  failed.push([start],start.length);
  await assert.rejects(failed.finish(pcm), /Incomplete/);
});

test("avoid duplicate openers and architecture prompts while retaining different technical probes", () => {
  const total="Can you clarify how the percentages you listed sum to 100%?";
  const split="I split the budget: 40%, 20%, 15%, 10%, 10% and 5% as contingency.";
  assert.ok(redundantTotalCheck(total,split));
  assert.ok(!redundantTotalCheck(total,split.replace("40%","30%")));
  assert.ok(!redundantTotalCheck("Why did you pick 40%?",split));
  const planned = ["How would you test tenant isolation and deletion propagation before rolling out retrieval?"];
  assert.ok(repeatedProbe("How would you validate tenant isolation and deletion propagation?", planned));
  assert.ok(!repeatedProbe("How would you measure the cost of tenant isolation?", planned));
  assert.ok(repeatedProbe("Can you briefly introduce yourself?", ["Tell me a little about yourself?"]));
  assert.ok(repeatedProbe("Can you briefly walk us through your career journey, focusing on the roles that prepared you?", ["Tell me a little about yourself?"]));
  assert.ok(!repeatedProbe("Walk us through your incident response plan.", ["Tell me a little about yourself?"]));
  const leadership = ["This role requires leading 60 engineers across two locations. How would you scale your leadership approach?"];
  assert.ok(repeatedProbe("How would you scale your leadership to 60 engineers across two sites?", leadership));
  assert.ok(!repeatedProbe("How would you measure productivity across two locations with 60 engineers?", leadership));
  const asked = ["What architectural choices did you make to ensure low-latency, multi‑region GPU inference for fraud scoring?"];
  assert.ok(repeatedProbe("Describe your experience designing and operating a multi-region GPU inference service for fraud scoring. What were the key architectural decisions you made?", asked));
  assert.ok(!repeatedProbe("How did you measure GPU latency during failover?", asked));
  assert.ok(!enoughTimeForQuestion(14000, asked[0]));
  assert.ok(!enoughTimeForQuestion(45000, asked[0]));
  assert.ok(enoughTimeForQuestion(60000, asked[0]));
  assert.ok(!enoughTimeForQuestion(80300, asked[0], true));
  assert.ok(enoughTimeForQuestion(110000, asked[0], true));
});

test("speech cooldown accepts seconds, dates and missing Retry-After", () => {
  const now = Date.UTC(2026, 11, 14);
  assert.equal(new SpeechLimited("limit", "15", now).retryAt, now + 15000);
  assert.equal(new SpeechLimited("limit", new Date(now + 90000).toUTCString(), now).retryAt, now + 90000);
  for (const value of [null, "n/a", "0"]) {
    assert.equal(new SpeechLimited("limit", value, now).retryAt, now + 60000);
  }
});

for (const scenario of ["normal", "limited", "recovery", "buffered", "recognizing", "interrupted"]) {
const interrupted = scenario === "interrupted";
const draining = scenario === "buffered" || scenario === "recognizing";
const limited = scenario === "limited" || scenario === "recovery";
const recovers = scenario === "recovery";
test(interrupted ? "Transport stalls and a resumed pause do not split the answer" : draining ? "Finalize " + scenario + " speech once before saving" : recovers ? "Groq resumes on the next turn after Retry-After" : limited ? "Groq stops retrying exhausted speech quota and preserves every text turn" :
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
      assert.ok(!body.includes('name="prompt"'), "do not prime speech recognition with interviewer terms");
      assert.ok(body.includes("whisper-large-v3-turbo"));
      if (draining) await new Promise(resolve => setTimeout(resolve, 250));
      res.end(JSON.stringify({ text: interrupted && audioRequests === 1 ? "I added safe retries," : "I added safe retries to the payment worker." }));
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
  if (interrupted) {
    await new Promise(resolve=>setTimeout(resolve,1250));
    assert.equal(audioRequests,0);
    ws.send(pcm);
    ws.send(Buffer.alloc(32000));
    await until(()=>audioRequests === 1);
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(events.some(e=>e.type==="asr_ended"),false);
    ws.send(pcm);
    ws.send(Buffer.alloc(32000));
  }
  if (draining) {
    if (scenario === "recognizing") await until(() => audioRequests === 1);
    ws.send(JSON.stringify({ type: "finish_audio" }));
    ws.send(pcm);
    ws.send(JSON.stringify({ type: "text_input", content: "Late answer" }));
    await until(() => events.some(e => e.type === "audio_drained"));
    assert.deepEqual(events.slice(-2).map(e => e.type), ["asr_ended", "audio_drained"]);
    assert.equal(events.at(-2)?.text, "I added safe retries to the payment worker.");
    assert.equal(audioRequests, 1);
    assert.equal(requests.length, 0);
    return;
  }
  await until(() => events.some(event => event.data?.text === "Why did retries need idempotency keys?"));
  assert.equal(audioRequests, interrupted ? 2 : 1);
  assert.equal(events.filter(event=>event.type==="asr_ended").length,1);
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
import { redundantTotalCheck } from "../server/interview-turns";

test("follow-ups cannot invent latency targets or change their units", () => {
  const turns = ["We aimed for 120 milliseconds."];
  assert.ok(unsupportedLatency("How did you stay under 10 ms?", turns));
  assert.ok(unsupportedLatency("Why 120 seconds?", turns));
  assert.ok(!unsupportedLatency("How did you reach 0.12 seconds?", turns));
  assert.ok(!unsupportedLatency("Why 120 ms?", turns));
});
