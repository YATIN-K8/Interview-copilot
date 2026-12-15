import fs from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
export const ids = read("scripts/coding/sources.json");
const bank = fs
  .readdirSync("prisma/seeds")
  .filter((f) => f.endsWith(".json"))
  .flatMap((f) => read("prisma/seeds/" + f))
  .filter((q) => q.category === "coding" && q.language === "en");
export const questions = new Map(
  bank.map((q) => [
    createHash("sha256")
      .update(q.language + q.questionText)
      .digest("hex"),
    q,
  ]),
);
assert.equal(questions.size, bank.length, "Duplicate coding prompt");
export const records = [];
export const one = (...values) => values.map((x) => [x]);
export function task(i, title, detail, solution, inputs, options = {}) {
  const sourceId = ids[i],
    q = questions.get(sourceId);
  assert(q, "Missing source " + i);
  const fn = solution.name;
  const params = solution
    .toString()
    .match(/\(([^)]*)\)/)[1]
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");
  const topic =
    options.topic ??
    (i < 50
      ? "Implementation"
      : i < 70
        ? "Data structures"
        : i < 74
          ? "Graphs"
          : i < 93
            ? "Algorithms"
            : i < 127
              ? "Machine learning"
              : i < 133
                ? "AI systems"
                : "Algorithms");
  const behavior =
    q.codeLanguage === "java" ||
    /Angular|TypeScript|JUnit|Mockito/.test(q.questionText);
  const description =
    options.description ??
    (behavior
      ? "Behavior exercise · " +
        title +
        ". Implement the observable behavior below. Framework wiring and language-specific constructs are outside this check."
      : q.questionText.split(/\n\nExample/)[0]);
  const cases = inputs.map((args) => {
    assert.equal(args.length, params.split(", ").length, title);
    const expected = solution(...structuredClone(args));
    JSON.stringify(expected, (_, v) => {
      assert(
        v !== undefined && (typeof v !== "number" || Number.isFinite(v)),
        title,
      );
      return v;
    });
    return [args, expected];
  });
  assert.equal(
    new Set(cases.map((c) => JSON.stringify(c[0]))).size,
    cases.length,
    title,
  );
  assert(
    cases.length >= 5 &&
      new Set(cases.map((c) => JSON.stringify(c[1]))).size > 1,
    title,
  );
  const p = {
    sourceId,
    title,
    fn,
    topic,
    params,
    description,
    detail,
    level: { junior: "Easy", mid: "Medium", senior: "Hard" }[q.difficulty],
    hint: options.hint ?? q.hints[0],
    constraints: options.constraints ?? [
      "Use the argument order shown. Return JSON-compatible values.",
      "Each case has a 2 second CPU limit and 256 MB memory limit.",
    ],
    examples: cases.slice(0, 2).map((c) => [...c, ""]),
    hidden: cases.slice(2),
    ...(options.check ? { check: options.check } : {}),
  };
  records.push({ i, p, code: solution.toString(), language: "javascript" });
}
