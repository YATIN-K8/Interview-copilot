import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { createServer, type Server } from "node:http";
import { dirname, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { encode } from "next-auth/jwt";
import { chromium, type Browser, type Page, type Route } from "playwright";

const APP_CWD = resolve(dirname(fileURLToPath(import.meta.url)), "..");

type RelayConnection = {
  url: string;
  path: string;
};

const fixtureSessionId = "4ecfd4a0-3ee2-469e-a837-d362507cb0f9";
const fixtureAuthSecret = "functional-test-only-auth-secret";
let candidateCookie = "";
let recruiterCookie = "";
let browser: Browser;
let serverProcess: ChildProcess;
let baseUrl = "";
let fixtureServer: Server;
const fixtureUser = "b89c36df-36b6-4261-adb0-879bffa529ce";
const jd = "Own idempotent payment retries and measure failure rates.";
const answer = "I used one idempotency key per payment attempt.";
const fixtureQuestion = { text: "How did you prevent duplicate charges?", order: 0, type: "OPEN_ENDED" };
const fixtureInterview = {
  title: "Payments Engineer", objective: jd, language: "en", userId: fixtureUser, projectId: "fixture-project",
  voiceEnabled: true,
  assessmentCriteria: [{ name: "Payment reliability", description: "Reason about avoiding duplicate charges" }],
  questions: [fixtureQuestion],
};
const fixtureMessages: Array<Record<string, unknown>> = [];
const fixtureSession: Record<string, unknown> = {
  status: "IN_PROGRESS",
  startedAt: new Date().toISOString(),
  activitySegments: [],
  interview: fixtureInterview,
};
const modelInputs: string[] = [];

async function startFixtureServer() {
  let binding: Record<string, unknown> | undefined;
  fixtureServer = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    const json = (body: unknown) => {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    };

    if (url.pathname === "/auth/v1/user") {
      json({ id: fixtureUser, aud: "authenticated", email: "fixture@example.test" });
    } else if (url.pathname === "/chat/completions") {
      modelInputs.push(raw);
      const parsed = JSON.parse(raw);
      if (parsed.stream) {
        const generated = JSON.stringify({ ...fixtureInterview, questions: [fixtureQuestion] });
        res.setHeader("Content-Type", "text/event-stream");
        res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: generated } }] })}

data: [DONE]

`);
      } else {
        json({ choices: [{ message: { content: JSON.stringify({
          summary: "The candidate explained how idempotency keys prevent duplicate charges.",
          themes: ["Payment reliability"],
          notableQuotes: [answer, "I rewrote the entire gateway."],
          questionEvaluations: [{
            questionTurn: 1, answerTurn: 2, score: 8,
            evaluation: "The candidate used an idempotency key per payment attempt.",
          }],
        }) } }] });
      }
    } else if (url.pathname === "/rest/v1/interviews") {
      json({ ...fixtureInterview, id: "356c7537-611d-45ef-a5aa-ba09faf4fad3", isActive: true, requireInvite: false });
    } else if (url.pathname === "/rest/v1/rpc/reserve_interview_usage") {
      json(0);
    } else if (url.pathname === "/rest/v1/candidates") {
      assert.equal(url.searchParams.get("inviteToken"), "eq.functional-interview-invite");
      json({
        inviteExpiresAt: new Date(Date.now() + 3600000).toISOString(),
        interview: { ...fixtureInterview, isActive: true, requireInvite: true },
      });
    } else if (url.pathname === "/rest/v1/rpc/create_invite_session") {
      json({ id: fixtureSessionId });
    } else if (url.pathname === "/rest/v1/projects") {
      json({ organizationId: fixtureUser });
    } else if (url.pathname === "/rest/v1/live_ai_bindings") {
      if (req.method === "POST") {
        binding = JSON.parse(raw);
        res.writeHead(201).end();
      } else json(binding ? [binding] : []);
    } else if (url.pathname === "/rest/v1/personal_ai_connections" || url.pathname === "/rest/v1/interview_time_exemptions") {
      json([]);
    } else if (url.pathname === "/rest/v1/rpc/interview_clock") {
      json(300000);
    } else if (url.pathname === "/rest/v1/rpc/finish_interview_once") {
      const input = JSON.parse(raw);
      assert.equal(input.p_id, fixtureSessionId);
      const won = fixtureSession.status === "IN_PROGRESS";
      if (won) {
        fixtureSession.status = fixtureMessages.some(row => row.role === "USER" &&
          row.contentType === "TEXT" && String(row.content).trim()) ? "COMPLETED" : "ABANDONED";
        fixtureSession.totalDurationSeconds = input.p_duration;
        fixtureSession.completedAt = input.p_end;
      }
      json({ won, status: fixtureSession.status });
    } else if (url.pathname === "/rest/v1/rpc/save_voice_progress") {
      const progress = JSON.parse(raw);
      fixtureMessages.push(...progress.p_messages);
      fixtureSession.currentQuestionId = progress.p_question_id;
      json(null);
    } else if (url.pathname === "/rest/v1/sessions") {
      if (req.method === "PATCH") {
        Object.assign(fixtureSession, JSON.parse(raw));
        res.statusCode = 204;
        res.end();
      } else {
        const row = { ...fixtureSession, messages: fixtureMessages };
        json(req.headers.accept?.includes("vnd.pgrst.object") ? row : [row]);
      }
    } else if (url.pathname === "/rest/v1/messages") {
      if (req.method === "POST") {
        fixtureMessages.push(...JSON.parse(raw).map((message: Record<string, unknown>) => ({ timestamp: new Date().toISOString(), ...message })));
        res.statusCode = 201;
        res.end();
      } else {
        json(fixtureMessages);
      }
    } else {
      console.warn("Missing test fixture", req.method, url.pathname);
      res.statusCode = 404;
      json({ error: "Fixture endpoint not found" });
    }
  });
  fixtureServer.listen(0, "127.0.0.1");
  await once(fixtureServer, "listening");
  const address = fixtureServer.address();
  assert.ok(address && typeof address === "object");
  return `http://127.0.0.1:${address.port}`;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getFreePort(): Promise<number> {
  const net = await import("node:net");
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Failed to determine free port"));
        return;
      }
      const { port } = address;
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }
        resolve(port);
      });
    });
    server.on("error", reject);
  });
}

async function waitForHttp(url: string, timeoutMs = 60_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 404) return;
    } catch {
      // server still starting
    }
    await delay(500);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startAppServer(port: number, fixtureUrl: string): ChildProcess {
  const child = spawn(process.execPath, [resolve(APP_CWD, "node_modules/next/dist/bin/next"), "dev", "--port", String(port), "--hostname", "127.0.0.1"], {
    cwd: APP_CWD,
    env: {
      ...process.env,
      NEXTAUTH_SECRET: fixtureAuthSecret,
      NEXTAUTH_URL: `http://127.0.0.1:${port}`,
      VOICE_RELAY_SECRET: "functional-test-only-relay-secret",
      NODE_ENV: "development",
      INTERVIEW_BUILD_DIR: "build/functional-next",
      ENABLE_FUNCTIONAL_TEST_PAGES: "1",
      NEXT_PUBLIC_SUPABASE_URL: fixtureUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "fixture-anon",
      SUPABASE_URL: fixtureUrl,
      SUPABASE_ANON_KEY: "fixture-anon",
      SUPABASE_SERVICE_ROLE_KEY: "fixture-service",
      OPENAI_BASE_URL: fixtureUrl,
      OPENAI_API_KEY: "fixture-model",
      AI_CONNECTION_KEY: "",
      OPENAI_MODEL: "fixture-model",
      NEXT_PUBLIC_VOICE_RELAY_PRIMARY: "voice",
      NEXT_PUBLIC_VOICE_RELAY_URL: `ws://127.0.0.1:${port}/ws/voice`,
      NEXT_PUBLIC_OPENAI_VOICE_RELAY_URL: `ws://127.0.0.1:${port}/ws/openai-voice`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout?.on("data", (chunk) => {
    process.stdout.write(`[functional-next] ${chunk}`);
  });
  child.stderr?.on("data", (chunk) => {
    process.stderr.write(`[functional-next] ${chunk}`);
  });

  return child;
}

async function stopProcess(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  if (process.platform === "win32" && child.pid) {
    const cleanup = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    await once(cleanup, "exit");
    return;
  }
  child.kill("SIGTERM");
  await Promise.race([
    once(child, "exit"),
    delay(10_000).then(() => {
      if (child.exitCode === null) {
        child.kill("SIGKILL");
      }
    }),
  ]);
}

async function readRelayConnections(page: Page): Promise<RelayConnection[]> {
  return page.evaluate(() => {
    const raw = window.sessionStorage.getItem("__functionalRelayConnections");
    return raw ? (JSON.parse(raw) as RelayConnection[]) : [];
  });
}

async function waitForText(
  page: Page,
  text: string,
  timeoutMs = 10_000,
  exact = false,
): Promise<void> {
  const locator = page.getByText(text, { exact });
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (
      await locator
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      return;
    }
    await delay(100);
  }
  throw new Error(`Timed out waiting for text: ${text}`);
}

async function waitForCondition(
  predicate: () => Promise<boolean>,
  timeoutMs = 10_000,
  message = "Timed out waiting for condition",
): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await predicate()) return;
    await delay(100);
  }
  throw new Error(message);
}

before(async () => {
  const port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  const fixtureUrl = await startFixtureServer();
  serverProcess = startAppServer(port, fixtureUrl);
  await waitForHttp(`${baseUrl}/login`);
  // Compile the voice harness before Playwright starts its navigation timeout.
  recruiterCookie = await encode({ secret: fixtureAuthSecret, token: { sub: fixtureUser, email: "fixture@example.test" } });
  const harness = await fetch(`${baseUrl}/functional-tests/voice`, {
    headers: { Cookie: "next-auth.session-token=" + recruiterCookie }, redirect: "error",
  });
  assert.equal(harness.status, 200);
  // Warm the ticket handler before timing relay connection and turn-taking.
  const created = await fetch(`${baseUrl}/api/trpc/session.createFromInvite`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ json: { inviteToken: "functional-interview-invite" } }),
  });
  assert.equal(created.status, 200, await created.text());
  candidateCookie = created.headers.getSetCookie().find(value => value.startsWith("candidate-"))!.split(";")[0];
  const ticketInput = JSON.stringify({
    interviewId: "356c7537-611d-45ef-a5aa-ba09faf4fad3",
    sessionId: fixtureSessionId,
  });
  const anonymousTicket = await fetch(`${baseUrl}/api/voice/token`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: ticketInput,
  });
  assert.equal(anonymousTicket.status, 403);
  const ticket = await fetch(`${baseUrl}/api/voice/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: candidateCookie },
    body: JSON.stringify({
      interviewId: "356c7537-611d-45ef-a5aa-ba09faf4fad3",
      sessionId: "4ecfd4a0-3ee2-469e-a837-d362507cb0f9",
    }),
  });
  assert.equal(ticket.status, 200);
  browser = await chromium.launch({
    headless: true,
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL,
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
});

after(async () => {
  await browser?.close();
  if (serverProcess) await stopProcess(serverProcess);
  fixtureServer?.closeAllConnections();
  fixtureServer?.close();
});

test("signed-out entry routes lead to the authentication pages and old candidate links lead to AI launch", async () => {
  for (const path of ["/login", "/register", "/"]) {
    const response = await fetch(baseUrl + path);
    assert.equal(new URL(response.url).pathname, path === "/" ? "/login" : path);
  }
  const response = await fetch(baseUrl + "/interviews/example/prep", {redirect:"manual"});
  assert.equal(new URL(response.headers.get("location")!).pathname, "/interviews/example/edit");
  assert.equal(new URL(response.headers.get("location")!).searchParams.get("launch"), "ai");
});

async function interviewBrowserContext() {
  const context = await browser.newContext({ locale: "en-US", permissions: ["microphone", "camera"] });
  // Generate media inside each page so one test cannot retain another test's camera.
  await context.addInitScript({ content: `
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async ({ audio, video }) => {
      const stream = new MediaStream();
      if (video) {
        const canvas = document.createElement("canvas");
        const brush = canvas.getContext("2d");
        const videoTrack = canvas.captureStream(15).getVideoTracks()[0];
        const timer = setInterval(() => {
          if (videoTrack.readyState === "ended") return clearInterval(timer);
          brush.fillStyle = Date.now() % 2 ? "#222" : "#333";
          brush.fillRect(0, 0, canvas.width, canvas.height);
        }, 65);
        stream.addTrack(videoTrack);
      }
      if (audio) {
        const ctx = new AudioContext();
        const destination = ctx.createMediaStreamDestination();
        const tone = ctx.createOscillator();
        tone.connect(destination);
        tone.start();
        await ctx.resume();
        stream.addTrack(destination.stream.getAudioTracks()[0]);
      }
      return stream;
    };
  ` });
  context.on("page", page => {
    page.on("pageerror", error => console.error("Browser error:", error.message));
  });
  return context;
}

async function voiceBrowserContext() {
  const context = await interviewBrowserContext();
  await context.addCookies([{ name: "candidate-" + fixtureSessionId, value: candidateCookie.split("=")[1], url: baseUrl }, { name: "next-auth.session-token", value: recruiterCookie, url: baseUrl }]);
  return context;
}

test("English interviews try the voice relay first and fail over to OpenAI", async () => {
  const context = await voiceBrowserContext();
  const page = await context.newPage();
  await page.goto(
    `${baseUrl}/functional-tests/voice?language=en&scenario=english-failover`,
  );
  await waitForCondition(
    async () =>
      (await page.getByTestId("harness-ready").textContent()) === "true",
    5_000,
    "Expected functional voice harness mocks to be ready",
  );
  await page.bringToFront();
  await page.getByRole("button", { name: "Start Voice Interview" }).click();

  await waitForCondition(async () => (await readRelayConnections(page)).length === 2);

  const connections = await readRelayConnections(page);
  assert.deepEqual(
    connections.map((entry) => entry.path),
    ["/ws/voice", "/ws/openai-voice"],
  );

  await context.close();
});

test("Chinese interviews also try the voice relay first and fail over to OpenAI", async () => {
  const context = await voiceBrowserContext();
  const page = await context.newPage();
  await page.goto(
    `${baseUrl}/functional-tests/voice?language=zh-CN&scenario=chinese-failover`,
  );
  await waitForCondition(
    async () =>
      (await page.getByTestId("harness-ready").textContent()) === "true",
    5_000,
    "Expected functional voice harness mocks to be ready",
  );
  await page.bringToFront();
  await page.getByRole("button", { name: "Start Voice Interview" }).click();

  await waitForCondition(async () => (await readRelayConnections(page)).length === 2);

  const connections = await readRelayConnections(page);
  assert.deepEqual(
    connections.map((entry) => entry.path),
    ["/ws/voice", "/ws/openai-voice"],
  );

  await context.close();
});

test("voice interview shows Thinking after user speech finalizes", async () => {
  const context = await voiceBrowserContext();
  const page = await context.newPage();

  await page.goto(
    `${baseUrl}/functional-tests/voice?language=en&scenario=thinking-after-asr`,
  );
  await waitForCondition(
    async () =>
      (await page.getByTestId("harness-ready").textContent()) === "true",
    5_000,
    "Expected functional voice harness mocks to be ready",
  );
  await page.bringToFront();
  await page.getByRole("button", { name: "Start Voice Interview" }).click();

  await waitForText(page, "Thinking...", 8_000);
  const bodyText = (await page.locator("body").textContent()) ?? "";
  assert.equal(bodyText.includes("I led a reporting dashboard project"), true);
  assert.equal(
    bodyText.includes("Speak naturally — AI will respond automatically"),
    false,
  );

  await context.close();
});

test("voice interview keeps Thinking visible until the agent response returns", async () => {
  const context = await voiceBrowserContext();
  const page = await context.newPage();

  await page.goto(
    `${baseUrl}/functional-tests/voice?language=en&scenario=thinking-until-response`,
  );
  await waitForCondition(
    async () =>
      (await page.getByTestId("harness-ready").textContent()) === "true",
    5_000,
    "Expected functional voice harness mocks to be ready",
  );
  await page.bringToFront();
  await page.getByRole("button", { name: "Start Voice Interview" }).click();

  await waitForText(page, "Thinking...", 8_000);
  await delay(500);
  assert.equal(
    await page.getByText("Thinking...", { exact: true }).first().isVisible(),
    true,
  );
  let bodyText = (await page.locator("body").textContent()) ?? "";
  assert.equal(
    bodyText.includes("Speak naturally — AI will respond automatically"),
    false,
  );

  await page.evaluate(() => window.dispatchEvent(new Event("functional-release-reply")));
  await waitForText(page, "Thanks for explaining that project.", 8_000);
  await waitForCondition(
    async () =>
      !(await page
        .getByText("Thinking...", { exact: true })
        .first()
        .isVisible()
        .catch(() => false)),
    5_000,
    "Expected Thinking to clear once the agent response is visible",
  );
  bodyText = (await page.locator("body").textContent()) ?? "";
  assert.equal(bodyText.includes("Thanks for explaining that project."), true);

  await context.close();
});

test("voice completion shows the farewell, waits for final save, and only then notifies the parent", async () => {
  const context = await voiceBrowserContext();
  const page = await context.newPage();
  let resolveSave: (() => void) | null = null;
  const saveBodies: unknown[] = [];

  await page.route("**/api/voice/save", async (route: Route) => {
    const payload = JSON.parse(route.request().postData() || "{}");
    if (payload.complete) {
      saveBodies.push(payload);
      await new Promise<void>((resolve) => {
        resolveSave = resolve;
      });
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.goto(
    `${baseUrl}/functional-tests/voice?language=en&scenario=farewell-complete`,
  );
  await waitForCondition(
    async () =>
      (await page.getByTestId("harness-ready").textContent()) === "true",
    5_000,
    "Expected functional voice harness mocks to be ready",
  );
  await page.bringToFront();
  await page.getByRole("button", { name: "Start Voice Interview" }).click();

  await waitForText(page, "Understood, we're all set. Thanks for your time today and take care.", 12_000);
  const earlyBodyText = (await page.locator("body").textContent()) ?? "";
  assert.equal(
    earlyBodyText.includes(
      "Understood, we're all set. Thanks for your time today and take care.",
    ),
    true,
  );
  assert.equal(earlyBodyText.includes("Thank you!"), false);
  assert.equal(
    await page.getByTestId("parent-complete").textContent(),
    "false",
  );

  await waitForCondition(
    async () => saveBodies.length === 1,
    6_000,
    "Expected final voice save to be sent once",
  );

  const [savePayload] = saveBodies as Array<Record<string, unknown>>;
  assert.equal(savePayload.complete, true);
  assert.equal(
    await page.getByTestId("parent-complete").textContent(),
    "false",
  );

  const fn = resolveSave as (() => void) | null;
  if (fn) fn();

  await delay(500);
  assert.equal(await page.getByTestId("parent-complete").textContent(), "true");

  await context.close();
});

test("invite onboarding opens a voice room and closes it after the third recorded departure", async () => {
  const context = await interviewBrowserContext();
  const page = await context.newPage();
  await page.route("**/api/auth/session", route => route.fulfill({ json: {} }));
  let departures = 0;
  const sessionId = "a219bd71-2501-4b9b-8c6d-0a5fa95a9aa2";
  const interview = {
    id: "4b36a5ae-b450-49f2-878b-1fff9ed17fb0",
    title: "Payments Platform Engineer",
    objective: "Assess payment reliability",
    aiName: "Interviewer",
    aiTone: "PROFESSIONAL",
    language: "en",
    followUpDepth: "LIGHT",
    voiceEnabled: true,
    videoEnabled: false,
    chatEnabled: false,
    antiCheatingEnabled: true,
    questions: [{ id: "worker", text: "How did you handle payment retries?", order: 0, type: "OPEN_ENDED" }],
  };
  await page.route("**/api/trpc/**", async (route) => {
    const url = new URL(route.request().url());
    const calls = url.pathname.split("/").at(-1)!.split(",");
    const responses = calls.map((call) => {
      let data: unknown;
      console.info("Invite API", call);
      if (call === "session.createFromInvite") {
        data = { interview, session: { id: sessionId, status: departures === 3 ? "ABANDONED" : "IN_PROGRESS" } };
      } else if (call === "session.reportAntiCheatingViolation") {
        const payload = route.request().postDataJSON()["0"].json;
        assert.equal(payload.sessionId, sessionId);
        if (payload.violation.type === "page_departure") departures += 1;
        data = { departures, cancelled: departures === 3 };
      } else {
        data = [];
      }
      return { result: { data: { json: data } } };
    });
    await route.fulfill({ json: url.searchParams.has("batch") ? responses : responses[0] });
  });
  await page.route("**/api/voice/save", route => route.fulfill({ json: { ok: true } }));
  await page.route("**/api/session/clock", route => route.fulfill({ json: { ms: 300000 } }));
  await page.route("**/api/voice/token", route => route.fulfill({ json: { ticket: "fixture" } }));
  await page.route("**/api/voice/tts-s2s**", route => route.fulfill({ status: 503 }));
  let fallbackStarted = 0;
  let audioAfterFallback = 0;
  await page.route("**/kvoice/worker.js", route => route.fulfill({ contentType: "text/javascript", body: "self.onmessage = () => {};" }));
  await page.routeWebSocket(/(?:\/ws\/voice|localhost:8767\/)$/, (socket) => {
    socket.onMessage((raw) => {
      const message = JSON.parse(raw.toString());
      if (message.type === "mic_test") {
        socket.send(JSON.stringify({ type: "ready", sessionId: "mic-test" }));
      } else if (message.type === "init") {
        assert.equal(message.context.objective, interview.objective);
        socket.send(JSON.stringify({ type: "ready", sessionId }));
        fallbackStarted = Date.now();
        socket.send(JSON.stringify({ type: "error", message: "The interview voice is temporarily unavailable." }));
        socket.send(JSON.stringify({ type: "tts_text", data: { text: interview.questions[0].text } }));
        socket.send(JSON.stringify({ type: "tts_ended" }));
      } else if (message.type === "audio" && page.url().includes("fixture-invite")) {
        if (fallbackStarted) {
          if (Date.now() - fallbackStarted >= 2000) audioAfterFallback++;
          return;
        }
        socket.send(JSON.stringify({ type: "asr_ended", text: "I can hear you." }));
      }
    });
  });
  try {
    await page.goto(`${baseUrl}/i/invite/fixture-invite/session`, { timeout: 90000 });
    try {
      await page.getByRole("checkbox").check({ timeout: 60000 });
    } catch (error) {
      console.warn("Invite onboarding state", (await page.locator("body").innerText()).slice(0, 500));
      throw error;
    }
    await page.getByRole("button", { name: "Next", exact: true }).click();
    assert.equal(await page.getByText("Screen Sharing", { exact: true }).count(), 0);
    // Reproduce a cold relay. The preliminary permission stream closes before
    // the actual capture stream opens, even if the prompt has already ended.
    await page.evaluate(() => {
      const devices = navigator.mediaDevices;
      const open = devices.getUserMedia.bind(devices);
      devices.getUserMedia = async (options) => {
        if (typeof options?.audio === "object" && options.audio.sampleRate === 16000) {
          devices.getUserMedia = open;
          await new Promise<void>(resolve => {
            window.addEventListener("qa-open-mic", () => resolve(), { once: true });
            document.body.dataset.micPending = "yes";
          });
        }
        return open(options);
      };
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        if (this.src.includes("hannah-mic-check")) {
          HTMLMediaElement.prototype.play = play;
          this.addEventListener("ended", () => { document.body.dataset.greetingEnded = "yes"; });
        }
        return play.call(this);
      };
    });
    await page.getByRole("button", { name: "Test Microphone" }).click();
    await page.waitForSelector('body[data-mic-pending="yes"][data-greeting-ended="yes"]');
    await waitForText(page, "Connecting microphone...");
    assert.equal(await page.getByText(/Please say "yes"/).count(), 0);
    await page.evaluate(() => window.dispatchEvent(new Event("qa-open-mic")));
    await page.getByRole("button", { name: "Enter interview" }).click();
    await page.bringToFront();
    await page.getByRole("button", { name: "Start Voice Interview" }).click();
    await waitForText(page, interview.questions[0].text);
    assert.equal(await page.getByText("Next", { exact: true }).count(), 0);

    for (let i = 0; i < 60 && !audioAfterFallback; i++) await delay(100);
    assert.ok(audioAfterFallback > 0, "Stalled speech synthesis must allow an answer to the visible prompt");
    for (let count = 1; count <= 3; count += 1) {
      await page.evaluate(() => window.dispatchEvent(new Event("blur")));
      if (count < 3) {
        await waitForText(page, `Warning ${count} of 2. A third departure ends the interview.`);
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await page.getByRole("button", { name: "Return to interview" }).click();
      }
    }
    await waitForText(page, "Interview ended", 10_000, true);
    assert.equal(departures, 3);
    await page.reload();
    await waitForText(page, "Interview ended", 10_000, true);
  } finally {
    await context.close();
  }
});


test("JD generation and recruiter reporting use the actual API routes and saved transcript", async () => {
  // Prior voice scenarios autosave to the same in-memory session. Start this
  // transcript at turn 1 so evidence references are independent of test order.
  fixtureMessages.length = 0;
  modelInputs.length = 0;
  const authorization = "Bearer fixture-recruiter";
  const generated = await fetch(`${baseUrl}/api/ai/generate`, {
    method: "POST",
    headers: { Cookie: "next-auth.session-token=" + recruiterCookie, authorization, "Content-Type": "application/json" },
    body: JSON.stringify({ jobDescription: jd, language: "en", durationMinutes: 15 }),
  });
  assert.equal(generated.status, 200);
  assert.ok((await generated.text()).includes(fixtureQuestion.text));
  assert.ok(modelInputs[0].includes(jd));

  const sessionId = fixtureSessionId;
  const saved = await fetch(`${baseUrl}/api/voice/save`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: candidateCookie },
    body: JSON.stringify({
      sessionId, complete: true,
      messages: [
        { role: "assistant", content: fixtureQuestion.text },
        { role: "user", content: answer },
      ],
    }),
  });
  assert.equal(saved.status, 200);
  assert.equal(fixtureSession.status, "COMPLETED");
  assert.ok(typeof fixtureSession.totalDurationSeconds === "number" && Number.isFinite(fixtureSession.totalDurationSeconds));

  const report = await fetch(`${baseUrl}/api/ai/summarize`, {
    method: "POST",
    headers: { Cookie: "next-auth.session-token=" + recruiterCookie, authorization, "Content-Type": "application/json" },
    body: JSON.stringify({ sessionId }),
  });
  assert.equal(report.status, 200);
  assert.ok(modelInputs.some(input => {
    const { messages } = JSON.parse(input);
    return input.includes(jd) && messages.some((m: { content: unknown }) =>
      typeof m.content === "string" &&
      m.content.includes(JSON.stringify([1, "Interviewer", fixtureQuestion.text])) &&
      m.content.includes(JSON.stringify([2, "Participant", answer]))
    );
  }));
  const { questionEvaluations } = await report.json();
  assert.equal(questionEvaluations.length, 1);
  assert.equal(questionEvaluations[0].question, fixtureQuestion.text);
  assert.equal(questionEvaluations[0].evidence, answer);
  assert.equal(questionEvaluations[0].score, 8);
  assert.deepEqual((fixtureSession.insights as { notableQuotes: string[] }).notableQuotes, [answer]);
  assert.match(String(fixtureSession.summary), /idempotency keys/);
});
