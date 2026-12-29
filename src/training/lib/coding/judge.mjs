import { request } from "node:https";
import { launcher, nativeInput } from "./native-run.mjs";
import { native } from "./native.mjs";
import { setTimeout as wait } from "node:timers/promises";
import { problems as catalog } from "./problems.mjs";
import { matches } from "./checks.mjs";
// Candidate SQL is plain input to a fresh in-memory database in the Judge0 worker.
// Neither Antifirm's database nor the Judge0 control database runs it.
const sqlite = String.raw`
import sqlite3,sys,json
schema, tables, query = json.load(sys.stdin)
db=sqlite3.connect(":memory:")
db.executescript(schema)
for name, rows in tables.items():
    if rows:
        db.executemany("insert into "+name+" values ("+",".join(["?"]*len(rows[0]))+")",rows)
db.commit()
db.execute("pragma query_only=on")
allowed={sqlite3.SQLITE_SELECT,sqlite3.SQLITE_READ,sqlite3.SQLITE_FUNCTION,sqlite3.SQLITE_RECURSIVE}
db.set_authorizer(lambda action,*args: sqlite3.SQLITE_OK if action in allowed else sqlite3.SQLITE_DENY)
results=[]
statement=""
for char in query+";":
    statement+=char
    if char==";" and sqlite3.complete_statement(statement):
        cursor=db.execute(statement)
        if cursor.description:
            results.append(cursor.fetchmany(201))
        statement=""
print("__ANSWER__"+json.dumps(results))
`;
export function createJudge(secret, problems = catalog) {
  const headers = {
    "X-Auth-Token": secret,
    "Content-Type": "application/json",
  };
  const config = process.env.JUDGE0_TLS;
  const tls = config && JSON.parse(Buffer.from(config, "base64").toString());
  async function judge(route, body) {
    if (config) {
      if (!tls?.key || !tls.cert || !tls.ca || !tls.ip)
        throw Error("Incomplete runner configuration");
      return new Promise((resolve, reject) => {
        const req = request(
          {
            hostname: tls.ip,
            servername: "antifirm-server",
            ca: tls.ca,
            cert: tls.cert,
            key: tls.key,
            rejectUnauthorized: true,
            path: "/" + route,
            method: body ? "POST" : "GET",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(12000),
          },
          (res) => {
            const chunks = [];
            let bytes = 0;
            res.on("error", reject);
            res.on("data", (chunk) => {
              bytes += chunk.length;
              if (bytes > 5000000)
                res.destroy(Error("Runner response too large"));
              else chunks.push(chunk);
            });
            res.on("end", () => {
              if (!res.statusCode || res.statusCode >= 300)
                return reject(Error("Runner HTTP " + res.statusCode));
              try {
                resolve(JSON.parse(Buffer.concat(chunks).toString()));
              } catch {
                reject(Error("Invalid runner response"));
              }
            });
          },
        );
        req.on("error", reject);
        req.end(body ? JSON.stringify(body) : undefined);
      });
    }
    const r = await fetch("http://127.0.0.1:23581/" + route, {
      headers,
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) throw Error("Judge0 HTTP " + r.status);
    return r.json();
  }
  const encode = (s) => Buffer.from(s).toString("base64");
  const decode = (s) => (s ? Buffer.from(s, "base64").toString() : "");
  const marker = "__ANSWER__";
  async function run({ id, language, code, submit }, retried = false) {
    const p = problems[id],
      py = language === "python";
    const n = native[p.fn];
    const target = n && n.language === language ? n : null;
    if (
      !target &&
      (p.schema ? language !== "sql" : !py && language !== "javascript")
    )
      throw Error("Unsupported challenge language");
    const wrapper =
      p.check === "compact"
        ? py
          ? '\nimport json,sys\na=json.load(sys.stdin)[0]\nk=compact(a)\nprint("\\n__ANSWER__"+json.dumps([k,a[:k]]))'
          : '\n;{const a=JSON.parse(require("fs").readFileSync(0,"utf8"))[0];const k=compact(a);console.log("\\n__ANSWER__"+JSON.stringify([k,a.slice(0,k)]))}'
        : py
          ? '\n\nimport sys, json\nprint("\\n__ANSWER__"+json.dumps(' +
            p.fn +
            "(*json.load(sys.stdin))))\n"
          : '\n\n;console.log("\\n__ANSWER__"+JSON.stringify(' +
            p.fn +
            '(...JSON.parse(require("fs").readFileSync(0,"utf8")))));\n';
    const cases = submit ? [...p.examples, ...p.hidden] : p.examples;
    const submissions = target
        ? [
            {
              language_id: 71,
              source_code: encode(launcher),
              stdin: encode(JSON.stringify(nativeInput(target, code, submit))),
              enable_network: false,
              cpu_time_limit: 15,
              wall_time_limit: 20,
              memory_limit: 512000,
              max_file_size: 1024,
            },
          ]
        : cases.map(([args]) => ({
            language_id: py || p.schema ? 71 : 63,
            source_code: encode(p.schema ? sqlite : code + wrapper),
            stdin: encode(
              JSON.stringify(p.schema ? [p.schema, args[0], code] : args),
            ),
            enable_network: false,
            cpu_time_limit: 2,
            wall_time_limit: 5,
            memory_limit: 256000,
            max_file_size: 64,
          }));
    return collect(submissions);

    async function collect(jobs, retryIndex = -1, prior = []) {
    const batch = await judge("submissions/batch?base64_encoded=true", { submissions: jobs });
    if (
      batch.length !== jobs.length ||
      batch.some((b) => !b.token)
    )
      throw Error("Submission declined");
    const tokens = batch.map((b) => b.token);
    for (let attempt = 0; attempt < 90; attempt++) {
      await wait(attempt < 5 ? 300 : 650);
      const { submissions } = await judge(
        "submissions/batch?base64_encoded=true&tokens=" +
          tokens.join(",") +
          "&fields=token,stdout,stderr,compile_output,status,time,memory",
      );
      let rows = tokens.map((t) => submissions.find((s) => s?.token === t));
      if (rows.some((s) => !s || s.status.id <= 2)) continue;
      if (rows.some((s) => s.status.id >= 13))
        throw Error("Judge0 runtime unavailable");
      // A worker can stall starting one interpreter. Only retry that one job
      // if every other interpreter finished quickly. Never raise its limits.
      if (retryIndex >= 0) {
        prior[retryIndex] = rows[0];
        rows = prior;
      } else if (!target && rows.length >= 3) {
        const stalled = rows.findIndex(s => s.status.id === 5);
        if (stalled >= 0 && rows.every((s, i) => i === stalled ||
            (s.status.id === 3 && s.time != null && Number(s.time) < 0.5))) {
          return collect([jobs[stalled]], stalled, rows);
        }
      }
      if (target) {
        const s = rows[0],
          stdout = decode(s.stdout);
        // A saturated worker can hit the wall clock long before its CPU budget.
        // Retry once in a clean sandbox, never relax execution limits.
        if (s.status.id === 5 && s.time != null && Number(s.time) < 12) {
          if (retried) throw Error("Judge0 worker overloaded");
          return run({ id, language, code, submit }, true);
        }
        let answers = [];
        try {
          answers = JSON.parse(
            stdout.slice(stdout.lastIndexOf(marker) + marker.length),
          );
        } catch {}
        const ok =
          s.status.id === 3 &&
          stdout.includes(marker) &&
          Array.isArray(answers);
        return target.tests.slice(0, submit ? undefined : 2).map((t, i) => {
          const correct = ok && answers[i] === true;
          return {
            hidden: i >= 2,
            correct,
            status: correct
              ? "Passed"
              : ok
                ? "Failed check"
                : s.status.description,
            ms: Math.round(Number(s.time) * 1000),
            kb: s.memory,
            ...(i < 2
              ? {
                  actual: correct ? "Passed" : "Failed",
                  error: ok
                    ? ""
                    : (stdout + "\n" + decode(s.stderr))
                        .split("\n")
                        .filter((line) =>
                          /^(Main\.java:\d+: error:|solution\.ts\(\d+,\d+\): error TS)/.test(
                            line,
                          ),
                        )
                        .join("\n")
                        .slice(0, 500) ||
                      "Could not run this solution. Check the required signatures and runtime limits.",
                }
              : {}),
          };
        });
      }
      return rows.map((s, i) => {
        const stdout = decode(s.stdout);
        const boundary = stdout.lastIndexOf(marker);
        const logs = boundary < 0 ? stdout : stdout.slice(0, boundary);
        const raw =
          boundary < 0 ? "" : stdout.slice(boundary + marker.length).trim();
        let actual;
        try {
          actual = JSON.parse(raw);
        } catch {}
        const expected = cases[i][1];
        const correct =
          s.status.id === 3 && matches(p, actual, expected, cases[i][0]);
        const hidden = i >= p.examples.length;
        return {
          hidden,
          correct,
          status:
            s.status.id === 3
              ? correct
                ? "Passed"
                : "Wrong answer"
              : s.status.description,
          ms: Math.round(Number(s.time) * 1000),
          kb: s.memory,
          ...(!hidden
            ? {
                actual:
                  (p.check === "compact" && Array.isArray(actual)
                    ? JSON.stringify(actual[0] ?? null)
                    : raw
                  ).slice(0, 1800) || "No return value",
                logs: logs.trim().slice(0, 1800),
                error: (decode(s.compile_output) || decode(s.stderr)).slice(
                  0,
                  1800,
                ),
              }
            : {}),
        };
      });
    }
    throw Error("Judge0 queue timeout");
    }
  }
  return run;
}
