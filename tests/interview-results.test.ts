import assert from "node:assert/strict";
import test from "node:test";
import { extractJson } from "../src/lib/ai/extract-json";
import { finishInterview } from "../src/lib/finish-interview";

test("model output parsing tolerates prose and formatting but rejects incomplete scores", () => {
  const score = { strengths: ["Scale"], result: { score: 7 } };
  assert.deepEqual(extractJson("Analysis " + JSON.stringify(score) + " done"), score);
  assert.deepEqual(extractJson('Intro {}\n```json\n{“score”:7}\n```'), { score: 7 });
  assert.deepEqual(extractJson('{"note":"one\ntwo"}'), { note: "one\ntwo" });
  assert.throws(() => extractJson("} {".padEnd(40000, "{")), /No JSON/);
  assert.throws(() => extractJson('{"score":}'), /not valid JSON/);
});

test("finish distinguishes duplicate callbacks from abandonment and rejects invalid results", async () => {
  const end = "2026-12-14T09:16:00Z";
  const run = (data: unknown, error?: Error) => finishInterview({
    async rpc(name: string, args: Record<string, unknown>) {
      assert.equal(name, "finish_interview_once");
      assert.deepEqual(args, { p_id: "test", p_end: end, p_duration: 30, p_start: null, p_close_at: end });
      return { data, error };
    },
  } as unknown as Parameters<typeof finishInterview>[0], "test", end, 30, { closeAt: end });
  assert.deepEqual(await run({ won: true, status: "COMPLETED" }), { won: true, abandoned: false });
  assert.deepEqual(await run({ won: false, status: "COMPLETED" }), { won: false, abandoned: false });
  assert.deepEqual(await run({ won: true, status: "ABANDONED" }), { won: true, abandoned: true });
  await assert.rejects(run(null), /Unexpected/);
  await assert.rejects(run({ won: true, status: "PENDING" }), /Unexpected/);
  await assert.rejects(run(null, new Error("unavailable")), /unavailable/);
});
