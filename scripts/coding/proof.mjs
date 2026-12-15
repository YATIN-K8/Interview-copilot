import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { problems } from "../../src/training/lib/coding/problems.mjs";

const proofPath = "scripts/coding/verified.json";
// A change to any execution input requires rechecking before seed or release.
export function fingerprint() {
  const hash = createHash("sha256");
  const sources = fs
    .readdirSync("scripts/coding")
    .filter((f) => /\.(mjs|py)$/.test(f))
    .sort()
    .map((f) => "scripts/coding/" + f);
  for (const path of [
    ...sources,
    ...["native", "native-run", "native-java", "native-angular"].map(
      (n) => "src/training/lib/coding/" + n + ".mjs",
    ),
    ...["Dockerfile", "package-lock.json", "setup.mjs"].map(
      (n) => "practice demo/native/" + n,
    ),
    "src/training/lib/coding/judge.mjs",
    "src/training/lib/coding/checks.mjs",
  ]) {
    hash
      .update(path)
      .update(fs.readFileSync(path, "utf8").replaceAll("\r\n", "\n"));
  }
  return hash.update(JSON.stringify(problems)).digest("hex");
}
export function saveProof(before, runs) {
  assert.equal(
    before,
    fingerprint(),
    "Files changed during verification. Rerun coding:verify.",
  );
  const keys = new Set(runs.map((r) => r.p.fn + "." + r.language));
  const expected = problems.flatMap((p) =>
    (p.schema ? ["sql"] : ["python", "javascript"]).map((l) => p.fn + "." + l),
  );
  assert.equal(expected.length, keys.size);
  assert.deepEqual(keys, new Set(expected));
  const cases = runs.reduce(
    (n, { p }) => n + p.hidden.length + p.examples.length,
    0,
  );
  const proof = {
    fingerprint: before,
    problems: problems.length,
    runs: runs.length,
    cases,
  };
  fs.writeFileSync(proofPath, JSON.stringify(proof, null, 2) + "\n");
  console.log(
    "Verified",
    proof.problems,
    "problems across",
    proof.runs,
    "language runs and",
    cases,
    "cases.",
  );
}
export function checkProof() {
  assert(
    fs.existsSync(proofPath) &&
      JSON.parse(fs.readFileSync(proofPath)).fingerprint === fingerprint(),
    "Missing or stale Judge0 checks. Run npm run coding:verify.",
  );
}
