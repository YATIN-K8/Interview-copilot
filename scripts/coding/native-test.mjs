import { native } from "../../src/training/lib/coding/native.mjs";
import { createJudge } from "../../src/training/lib/coding/judge.mjs";
import { solutions } from "./native-solutions.mjs";
import assert from "node:assert/strict";
const keys = process.argv.slice(2);
for (const [fn, n] of Object.entries(native)) {
  if (keys.length && !keys.includes(fn) && !keys.includes(n.language)) continue;
  const run = createJudge(process.env.JUDGE0_LOCAL_TOKEN, [
    { fn, examples: [], hidden: [] },
  ]);
  try {
    for (const code of [solutions[fn], n.starter]) {
      assert(code);
      const rows = await run({
        id: 0,
        language: n.language,
        submit: true,
        code,
      });
      const valid = code === solutions[fn];
      assert.equal(rows.length, n.tests.length);
      assert.equal(
        rows.every((r) => r.correct),
        valid,
        JSON.stringify([rows[0], rows.map((r) => r.status)]),
      );
      assert(rows.slice(2).every((r) => r.hidden && !("actual" in r)));
    }
    console.log("PASS", fn, n.tests.length);
  } catch (e) {
    console.log("FAIL", fn, e.message.slice(0, 650));
    process.exitCode = 1;
  }
}
