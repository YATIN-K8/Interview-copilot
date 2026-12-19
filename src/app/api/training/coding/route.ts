import {wake} from "@/lib/compute";
export const maxDuration=220;
import { z } from "zod";
import { auth } from "@/training/lib/auth";
import { reserveUsage } from "@/lib/usage-admission";
import { nativeView } from "@/training/lib/coding/native.mjs";
import { problems } from "@/training/lib/coding/problems.mjs";
import { createJudge } from "@/training/lib/coding/judge.mjs";

const requestSchema = z
  .object({
    id: z
      .number()
      .int()
      .min(0)
      .max(problems.length - 1),
    fn: z.string().max(100).optional(),
    language: z.enum([
      "python",
      "javascript",
      "sql",
      "java",
      "typescript",
      "angular",
    ]),
    code: z
      .string()
      .max(16000)
      .refine((s) => !!s.trim()),
    submit: z.boolean(),
    userId: z.string().min(1).max(128),
  })
  .strict();
const fail = (status: number, error: string) =>
  Response.json({ error }, { status });
const running = new Set<string>();
export async function POST(req: Request) {
  const hosted = Boolean(process.env.JUDGE0_TLS);
  const token = hosted ? "mtls" : process.env.JUDGE0_LOCAL_TOKEN;
  if (!token) return fail(503, "Coding practice is unavailable.");
  const host = req.headers.get("host");
  if (
    !host ||
    (hosted
      ? host !== "intcopilot.vercel.app"
      : !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) ||
    req.headers.get("origin") !== (hosted ? "https://" : "http://") + host
  )
    return fail(403, "Invalid coding practice origin.");
  const session = await auth();
  if (!session) return fail(401, "Sign in again to continue.");
  const user = session.user.id;
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail(415, "Expected JSON.");
  const size = Number(req.headers.get("content-length") ?? -1);
  if (!Number.isSafeInteger(size) || size < 1 || size > 100000)
    return fail(413, "Invalid solution size.");
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return fail(
      400,
      "Check your language and enter up to 16,000 characters of code.",
    );
  if (parsed.data.userId !== user)
    return fail(403, "Account changed. Reload coding practice.");
  const problem = problems[parsed.data.id];
  if (
    (parsed.data.fn && parsed.data.fn !== problem.fn) ||
    (!["python", "javascript", "sql"].includes(parsed.data.language) &&
      nativeView(problem.fn)?.language !== parsed.data.language) ||
    Boolean(problem.schema) !== (parsed.data.language === "sql")
  )
    return fail(400, "Problem or language changed. Reload coding practice.");
  if (running.has(user) || running.size >= 2)
    return fail(429, "A run is still in progress. Try again shortly.");
  running.add(user);
  try {
    if (await reserveUsage("coding:" + user, "api", parsed.data.submit ? 3 : 1))
      return fail(429, "Too many runs. Try again in a minute.");
    if (hosted) await wake("judge");
    const run = createJudge(token);
    const results = await run(parsed.data);
    return Response.json(results, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return fail(503, "Code execution is unavailable. Please retry shortly.");
  } finally {
    running.delete(user);
  }
}
