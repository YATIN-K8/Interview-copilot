import { createJudge } from "../../src/training/lib/coding/judge.mjs";
import { records, questions, ids } from "./core.mjs";
import { createHash } from "node:crypto";
import fs from "node:fs";
import assert from "node:assert/strict";
import { problems } from "../../src/training/lib/coding/problems.mjs";
import { fingerprint, saveProof } from "./proof.mjs";
const before = fingerprint();
const modules = process.argv.slice(2);
const all = !modules.length;
for (const name of all
  ? [
      "basics",
      "structures",
      "algorithms",
      "applied",
      "ml",
      "agents",
      "advanced",
      "sql",
    ]
  : modules)
  await import("./" + name + ".mjs");
const token = process.env.JUDGE0_TLS ? "mtls" : process.env.JUDGE0_LOCAL_TOKEN;
assert(token, "Set JUDGE0_LOCAL_TOKEN");
if (all) {
  const { checkBank } = await import("./catalog.mjs");
  checkBank();
  assert.deepEqual(
    new Set([...records.map((r) => r.i), 19]),
    new Set([...questions.keys()].map((id) => ids.indexOf(id))),
  );
  assert.equal(records.length + 1, questions.size);
  for (const r of records)
    assert.deepEqual(
      JSON.parse(JSON.stringify(r.p)),
      problems.find((x) => x.sourceId === r.p.sourceId),
      r.p.title,
    );
}
if (all) {
  const { examples } = await import("./originals.mjs");
  for (const [j, language] of ["python", "javascript"].entries()) {
    for (const [i, code] of examples[j].entries())
      records.push({ i: "original" + i, p: problems[i], code, language });
  }
}
const [imports, ...bodies] = fs
  .readFileSync("scripts/coding/oracles.py", "utf8")
  .replaceAll("\r\n", "\n")
  .split(/^def /m);
const python = new Map(
  bodies.map((body) => [body.split("(")[0], imports + "def " + body.trimEnd()]),
);
for (const { i, p, language } of [...records]) {
  if (language === "javascript" && typeof i === "number") {
    const code = python.get(p.fn);
    if (all) assert(code, "Missing Python reference " + p.fn);
    if (code) records.push({ i, p, language: "python", code });
  }
}
const catalog = records.map((r) => r.p);
const run = createJudge(token, catalog);
const digest = (s) => createHash("sha256").update(s).digest("hex");
const engine = ["checks", "judge"]
  .map((k) =>
    fs
      .readFileSync("src/training/lib/coding/" + k + ".mjs", "utf8")
      .replaceAll("\r\n", "\n"),
  )
  .join("");
const checks = process.env.JUDGE0_TLS
  ? "build/hosted-checks-" + Date.now()
  : "build/coding-checks";
console.log("Evidence", checks);
fs.mkdirSync(checks, { recursive: true });
let next = 0,
  fail = 0;
async function check() {
  while (next < records.length) {
    const id = next++,
      { i, p, code, language } = records[id];
    const key = digest(
      engine +
        JSON.stringify({ p, code: code.replaceAll("\r\n", "\n"), language }),
    );
    const file =
      checks + "/" + p.fn + (language === "python" ? ".py" : "") + ".json";
    if (fs.existsSync(file) && JSON.parse(fs.readFileSync(file)).key === key)
      continue;
    try {
      const rows = await run({ id, code, language, submit: true });
      assert.equal(rows.length, p.examples.length + p.hidden.length);
      for (const [index, row] of rows.entries()) {
        if (!row.correct)
          throw Error(index + " " + JSON.stringify(row).slice(0, 450));
        if (row.hidden)
          assert(!("actual" in row || "logs" in row || "error" in row));
      }
      fs.writeFileSync(
        file,
        JSON.stringify({
          key,
          title: p.title,
          language,
          passed: rows.length,
          hidden: p.hidden.length,
          at: new Date().toISOString(),
        }),
      );
      console.log("PASS", i, p.fn, rows.length);
    } catch (e) {
      fail++;
      console.log("FAIL", i, p.fn, e.message);
    }
  }
}
await Promise.all([check(), check()]);
console.log(
  records.length,
  "challenges checked including cached attestations.",
  fail,
  "failed",
);
if (fail) process.exitCode = 1;
else if (all) {
  await import("./native-test.mjs");
  if (!process.exitCode) saveProof(before, records);
}
