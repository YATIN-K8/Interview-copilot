import test from "node:test";
import { waitForService } from "../src/lib/service-readiness";

test("a delayed start retries readiness only and concurrent callers share it", async t => {
  const flag = process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND;
  process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND = "meet";
  try {
    let n = 0;
    t.mock.method(globalThis, "fetch", async (path: string) => {
      assert.equal(path, "/api/training/warm?service=meet");
      return new Response(null, { status: ++n === 1 ? 503 : 204 });
    });
    await Promise.all([waitForService("meet"), waitForService("meet")]);
    await waitForService("meet");
    assert.equal(n, 2);
  } finally {
    if (flag === undefined) delete process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND;
    else process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND = flag;
  }
});
import assert from "node:assert/strict";
import { ensureRunning, sweep, type Driver } from "../src/lib/compute-policy";

function mock() {
  let now = Date.now();
  const calls: string[] = [];
  const d: Driver = {
    async action(op) {
      calls.push(op);
      return op === "claim" ? "stop" : op === "touch" ? "check" : op;
    },
    async state() {
      return {
        status: "RUNNING",
        lastStartTimestamp: new Date(now - 3600000).toISOString(),
      };
    },
    async power(op) {
      calls.push(op);
    },
    async sample() {
      return { busy: false, at: now, idleSince: now - 1200000 };
    },
    async ready() {
      return true;
    },
    now: () => now,
    async delay(ms) {
      now += ms;
    },
  };
  return { d, calls };
}
for (const service of ["judge", "meet"] as const) {
  test(service + " observes its idle threshold", async () => {
    const { d, calls } = mock();
    const at = d.now(),
      cutoff = (service === "judge" ? 15 : 20) * 60000;
    d.sample = async () => ({ busy: false, at, idleSince: at - cutoff + 1 });
    assert.equal(await sweep(service, d), "active");
    d.sample = async () => ({ busy: false, at, idleSince: at - cutoff });
    assert.equal(await sweep(service, d), "stopping");
    assert.deepEqual(calls, ["claim", "stop"]);
  });
  test(
    service + " protects jobs, stale telemetry and previous boots",
    async () => {
      const { d, calls } = mock(),
        at = d.now(),
        idleSince = at - 1300000;
      for (const data of [
        { at, idleSince, busy: true },
        { at: at - 91000, idleSince, busy: false },
        { at, idleSince: at - 4000000, busy: false },
      ]) {
        d.sample = async () => data;
        assert.equal(await sweep(service, d), "protected");
      }
      d.sample = async () => {
        throw Error("missing");
      };
      await assert.rejects(sweep(service, d));
      assert(!calls.includes("stop"));
    },
  );
}
test("new activity or rollback vetoes idle sample", async () => {
  const { d, calls } = mock();
  d.action = async () => "keep";
  assert.equal(await sweep("meet", d), "keep");
  assert.equal(calls.length, 0);
});
test("hot request never contacts compute API", async () => {
  const { d } = mock();
  d.action = async () => "ready";
  d.state = async () => {
    throw Error("unexpected");
  };
  await ensureRunning(d);
});
test("one start during delayed boot, waits for app readiness", async () => {
  const { d, calls } = mock(),
    start = d.now();
  d.state = async () => ({
    status: d.now() - start < 10000 ? "TERMINATED" : "RUNNING",
  });
  d.ready = async () => d.now() - start >= 90000;
  await ensureRunning(d);
  assert.equal(d.now() - start, 90000);
  assert.equal(calls.filter((c) => c === "start").length, 1);
});
test("request arriving during shutdown retries after termination", async () => {
  const { d, calls } = mock();
  let stopping = true;
  d.action = async (op) => {
    if (op === "stopped") stopping = false;
    return stopping ? "stopping" : op;
  };
  d.state = async () => ({
    status: calls.includes("start") ? "RUNNING" : "TERMINATED",
  });
  await ensureRunning(d);
  assert.deepEqual(calls, ["start"]);
});
test("startup timeout is bounded", async () => {
  const { d } = mock();
  d.ready = async () => false;
  await assert.rejects(ensureRunning(d), /retry/);
});

test("slow Meet shutdown and cold boot survive multiple checks without duplicating a launch", async t => {
  const { d, calls } = mock();
  const start = d.now();
  const env = process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND;
  process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND = "meet";
  t.after(() => {
    if (env === undefined) delete process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND;
    else process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND = env;
  });
  t.mock.method(Date, "now", () => d.now() + 600000);
  t.mock.method(globalThis, "setTimeout", (callback: () => void, ms: number) => {
    void d.delay(ms);
    callback();
  });
  d.state = async () => ({
    status: d.now() - start < 135000 ? "STOPPING" : calls.includes("start") ? "RUNNING" : "TERMINATED",
  });
  d.ready = async () => d.now() - start >= 380000;
  let launches = 0;
  t.mock.method(globalThis, "fetch", async (path: string) => {
    if (path === "/api/interviewer/interview?action=quick-launch") {
      launches++;
      assert.ok(d.now() - start >= 380000);
      return Response.json({ candidate_id: "one", interviewer_url: "/room" });
    }
    assert.equal(path, "/api/training/warm?service=meet");
    try {
      await ensureRunning(d, 35000);
      return new Response(null, { status: 204 });
    } catch (error) {
      assert.ok(error instanceof StartupPending);
      return new Response(null, { status: 202 });
    }
  });
  await Promise.all([prepareHumanRoom("one"), prepareHumanRoom("one")]);
  assert.equal(launches, 1);
  assert.equal(calls.filter(c => c === "start").length, 1);
});

import { StartupPending } from "../src/lib/compute-policy";
import { prepareHumanRoom } from "../src/lib/prepare-human-room";
import { waitForInvite } from "../src/lib/service-readiness";

test("guest checks stay scoped to the invitation and stop immediately on denial", async t => {
  const env = process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND;
  process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND = "meet";
  Object.defineProperty(globalThis, "window", { configurable: true, value: { location: { origin: "https://example.test" } } });
  t.after(() => {
    Reflect.deleteProperty(globalThis, "window");
    if (env === undefined) delete process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND;
    else process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND = env;
  });
  let n = 0;
  t.mock.method(globalThis, "fetch", async (path: string, init: RequestInit) => {
    n++;
    assert.equal(path, "/meet/abc-defg-hij?interview=invite");
    assert.equal(init.method, "HEAD");
    return new Response(null, { status: 404 });
  });
  await assert.rejects(waitForInvite("https://example.test/meet", "abc-defg-hij", "invite", new AbortController().signal), /access/);
  assert.equal(n, 1);
});

test("Judge0 retries a dropped connection, a gateway timeout and a slow boot, and bounds a stuck startup", async t => {
  const env = process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND;
  process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND = "judge";
  t.after(() => {
    if (env === undefined) delete process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND;
    else process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND = env;
  });
  let time = Date.now();
  t.mock.method(Date, "now", () => time);
  t.mock.method(globalThis, "setTimeout", (cb: () => void, ms: number) => { time += ms; cb(); });
  let checks = 0;
  t.mock.method(globalThis, "fetch", async (path: string) => {
    assert.equal(path, "/api/training/warm?service=judge");
    checks++;
    if (checks === 1) throw new TypeError("Connection reset");
    if (checks === 2) return new Response(null, { status: 504 });
    time += 35000;
    return new Response(null, { status: checks === 6 ? 204 : 202 });
  });
  await Promise.all([waitForService("judge"), waitForService("judge")]);
  assert.equal(checks, 6);
  time += 61000;
  await assert.rejects(waitForService("judge"), /longer than expected/);
  assert.equal(checks, 14);
});
