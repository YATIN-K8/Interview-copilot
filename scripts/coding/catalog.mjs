import "./basics.mjs";
import "./structures.mjs";
import "./algorithms.mjs";
import "./applied.mjs";
import "./ml.mjs";
import "./agents.mjs";
import "./advanced.mjs";
import "./sql.mjs";
import { ids, questions, records } from "./core.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { native } from "../../src/training/lib/coding/native.mjs";
import { checkProof } from "./proof.mjs";
export function checkSources(bank = questions) {
  assert.equal(new Set(ids).size, ids.length, "Duplicate source ID");
  assert.deepEqual(
    new Set(ids),
    new Set(bank.keys()),
    "Coding prompt inventory changed. Add or update its executable exercise first (docs/practice-workspace.md).",
  );
  const data = records.map((r) => r.p);
  for (const p of data) {
    const q = bank.get(p.sourceId),
      n = native[p.fn];
    const required = /\b(?:Angular|TestBed|RxJS)\b/i.test(q.questionText)
      ? "angular"
      : q.codeLanguage === "java" || /JUnit|Mockito/i.test(q.questionText)
        ? "java"
        : /TypeScript/i.test(q.questionText)
          ? "typescript"
          : null;
    if (required)
      assert.equal(n?.language, required, "Missing native runtime for " + p.fn);
    if (n)
      assert(
        n.tests.length >= 5 &&
          n.starter &&
          n.detail &&
          new Set(n.tests.map((t) => t[1])).size >= 5,
        p.fn,
      );
  }
  for (const key of Object.keys(native))
    assert(
      data.some((p) => p.fn === key),
      key,
    );
  assert.deepEqual(
    new Set([...data.map((p) => p.sourceId), ids[19]]),
    new Set(ids),
    "Every coding prompt requires a runner",
  );
  assert.equal(data.length + 1, ids.length);
  assert.equal(new Set(data.map((p) => p.fn)).size, data.length);
  for (const p of data) {
    assert(
      p.hint && p.detail && p.description && p.constraints.length,
      "Incomplete " + p.fn,
    );
    assert(p.examples.length >= 2 && p.hidden.length >= 3, p.fn);
    assert.equal(
      new Set([...p.examples, ...p.hidden].map(([a]) => JSON.stringify(a)))
        .size,
      p.examples.length + p.hidden.length,
      p.fn,
    );
  }
  return data.sort((a, b) => ids.indexOf(a.sourceId) - ids.indexOf(b.sourceId));
}
const path = "src/training/lib/coding/bank.json";
export function checkBank() {
  const data = checkSources();
  const saved = JSON.parse(fs.readFileSync(path));
  assert.deepEqual(
    saved,
    JSON.parse(JSON.stringify(data)),
    "Coding answer keys differ from reviewed snapshots.",
  );
  return saved;
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  if (process.argv.includes("--write"))
    fs.writeFileSync(path, JSON.stringify(checkSources(), null, 2) + "\n");
  const saved = checkBank();
  if (!process.argv.includes("--write")) checkProof();
  console.log(
    questions.size,
    "bank prompts;",
    saved.length,
    "new exercises;",
    saved.filter((p) => p.schema).length,
    "SQL challenges",
  );
}
