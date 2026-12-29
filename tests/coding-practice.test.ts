import type {Result} from "../src/training/lib/coding/types";
import test from "node:test";
import assert from "node:assert/strict";
import { matches } from "../src/training/lib/coding/checks.mjs";
import { createJudge } from "../src/training/lib/coding/judge.mjs";
import { problems } from "../src/training/lib/coding/problems.mjs";

test("one isolated timeout gets a single retry with the same hidden job and limits", async t => {
  const batches: unknown[][] = [];
  t.mock.method(globalThis, "fetch", async (_url:string, options:RequestInit) => {
    if (options.method === "POST") {
      const { submissions } = JSON.parse(String(options.body));
      batches.push(submissions);
      return Response.json(submissions.map((_:unknown,i:number)=>({token:String(i)})));
    }
    const last = batches.at(-1)!;
    return Response.json({submissions:last.map((_,i)=>({
      token:String(i), time:last.length===1 || i===last.length-1 ? "2.01":"0.1",
      status:last.length===1 || i===last.length-1 ? {id:5,description:"Timed out"}:{id:3},
      stdout:Buffer.from("__ANSWER__[1,0]").toString("base64")
    }))});
  });
  const rows = await createJudge("test")({id:0,language:"python",code:"pass",submit:true});
  assert.equal(batches.length,2);
  assert.deepEqual(batches[1],[batches[0].at(-1)]);
  assert.equal(rows.length,batches[0].length);
  assert.equal(rows.at(-1)?.status,"Timed out");
  assert.equal(rows.at(-1)?.hidden,true);
  assert.ok(!("actual" in rows.at(-1)!));
});

test("coding runs only examples, submits private cases, and joins results by token", async (t) => {
  const p = problems[0];
  let count = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.ok(url.startsWith("http://127.0.0.1:23581/submissions/batch?"));
      if (options.method === "POST") {
        const { submissions } = JSON.parse(String(options.body));
        count = submissions.length;
        return Response.json(
          submissions.map(
            (
              s: {
                language_id: number;
                enable_network: boolean;
                cpu_time_limit: number;
              },
              i: number,
            ) => {
              assert.equal(s.enable_network, false);
              assert.equal(s.language_id, 71);
              assert.equal(s.cpu_time_limit, 2);
              return { token: String(i) };
            },
          ),
        );
      }
      return Response.json({
        submissions: Array.from({ length: count }, (_, i) => ({
          token: String(i),
          status: { id: 3 },
          memory: 3000,
          time: "0.10",
          stdout: Buffer.from(
            "trace\n__ANSWER__" + (i === 0 ? "[1,0]" : "[0,0]"),
          ).toString("base64"),
        })).reverse(),
      });
    },
  );
  const run = createJudge("local-test");
  const request = { id: 0, language: "python", code: "pass" };
  const examples = await run({ ...request, submit: false });
  assert.equal(examples.length, p.examples.length);
  assert.equal(examples[0].correct, true);
  assert.equal(examples[0].ms, 100);
  assert.equal(examples[1].correct, false);
  const submitted = await run({ ...request, submit: true });
  assert.equal(submitted.length, p.examples.length + p.hidden.length);
  for (const row of submitted.slice(p.examples.length)) {
    assert.equal(row.hidden, true);
    assert.deepEqual(Object.keys(row).sort(), [
      "correct",
      "hidden",
      "kb",
      "ms",
      "status",
    ]);
  }
});
test("judge failures are not converted to incorrect answers", async (t) => {
  t.mock.method(
    globalThis,
    "fetch",
    async () => new Response(null, { status: 503 }),
  );
  await assert.rejects(
    createJudge("test")({
      id: 1,
      language: "javascript",
      code: "",
      submit: false,
    }),
    /Judge0 HTTP 503/,
  );
});

test("coding exercises have distinct fixtures, private tests and stable editor names", () => {
  assert.equal(new Set(problems.map((p) => p.fn)).size, problems.length);
  for (const p of problems) {
    assert.ok(p.examples.length >= 2 && p.hidden.length >= 3, p.fn);
    const cases = [...p.examples, ...p.hidden];
    assert.equal(
      new Set(cases.map(([args]) => JSON.stringify(args))).size,
      cases.length,
      p.fn,
    );
    for (const [args, expected] of cases) {
      assert.equal(matches(p, undefined, expected, args), false, p.fn);
    }
  }
});

test("grading respects equivalent solutions without accepting incorrect output", () => {
  const grade = (
    fn: string,
    value: unknown,
    expected: unknown,
    args: unknown[] = [],
  ) => matches(problems.find((p) => p.fn === fn)!, value, expected, args);
  assert.ok(
    grade("groupAnagrams", [["b"], ["ab", "ba"]], [["ba", "ab"], ["b"]]),
  );
  assert.ok(!grade("groupAnagrams", [["ab"]], [["ab", "ab"]]));
  assert.ok(grade("supersequence", "bab", "aba", ["ab", "ba"]));
  assert.ok(!grade("supersequence", "bbb", "aba", ["ab", "ba"]));
  assert.ok(grade("compact", [2, [1, 2]], 2, [[1, 1, 2]]));
  assert.ok(!grade("compact", [2, [1, 1]], 2, [[1, 1, 2]]));
  assert.ok(grade("weightedLoss", 0.333333, 1 / 3));
  assert.ok(!grade("weightedLoss", 0.33, 1 / 3));
  assert.ok(!grade("knight", [[0, 1]], [[0, 0]], [1]));
});

test("SQL and function submissions cannot interchange runtimes", async () => {
  const run = createJudge("local-test");
  for (const [id, language] of [
    [0, "sql"],
    [problems.findIndex((p) => p.schema), "python"],
  ] as const) {
    await assert.rejects(
      run({ id, language, submit: true, code: "pass" }),
      /Unsupported challenge language/,
    );
  }
});
test("native runs compile once in a network-disabled Judge0 job and withhold private checks", async (t) => {
  const id = problems.findIndex((p) => p.fn === "lengthGroups");
  let count = 0;
  t.mock.method(
    globalThis,
    "fetch",
    async (url: string, options: RequestInit) => {
      assert.ok(url.startsWith("http://127.0.0.1:23581/"));
      if (options.method === "POST") {
        const { submissions } = JSON.parse(String(options.body));
        assert.equal(submissions.length, 1);
        const job = submissions[0];
        assert.equal(job.enable_network, false);
        const [kind, source] = JSON.parse(
          Buffer.from(job.stdin, "base64").toString(),
        );
        assert.equal(kind, "java");
        assert.ok(source.includes("class Solution"));
        count = source.split("try{results.add(").length - 1;
        return Response.json([{ token: "native" }]);
      }
      return Response.json({
        submissions: [
          {
            token: "native",
            status: { id: 3 },
            memory: 100,
            time: "0.1",
            stdout: Buffer.from(
              "__ANSWER__" + JSON.stringify(Array(count).fill(true)),
            ).toString("base64"),
          },
        ],
      });
    },
  );
  const run = createJudge("test");
  for (const submit of [false, true]) {
    const rows: Result[] = await run({
      id,
      language: "java",
      code: "class Solution{}",
      submit,
    });
    assert.equal(rows.length, submit ? 5 : 2);
    assert.ok(rows.every((r) => r.correct));
    assert.ok(
      rows
        .slice(2)
        .every((r) => r.hidden && !("actual" in r) && !("error" in r)),
    );
  }
});

test("framework workloads retry a wall timeout once without relaxing the sandbox", async t => {
  const id = problems.findIndex(p => p.fn === "storage");
  let cpu = "8.1", jobs = 0;
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    if (options.method === "POST") {
      jobs++;
      const job = JSON.parse(String(options.body)).submissions[0];
      assert.equal(job.enable_network, false);
      assert.equal(job.cpu_time_limit, 15);
      assert.equal(job.wall_time_limit, 20);
      return Response.json([{token:"test"}]);
    }
    return Response.json({submissions:[{token:"test", time:cpu, status:{id:5,description:"Time Limit Exceeded"}}]});
  });
  const run = createJudge("test");
  const args = { id, language:"angular", code:"class Solution {}", submit:true };
  await assert.rejects(run(args), /overloaded/);
  assert.equal(jobs, 2);
  cpu = "15";
  const rows = await run(args);
  assert.equal(jobs, 3);
  assert.equal(rows[0].status, "Time Limit Exceeded");
});
