import { timingSafeEqual } from "node:crypto";
import { idleCheck, managed, wake } from "@/lib/compute";

export const maxDuration = 150;

export async function POST(req: Request) {
  const key = process.env.ANTIFIRM_IDLE_SECRET;
  const supplied = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + key);
  if (
    !key ||
    key.length < 40 ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    return new Response(null, { status: 404 });
  // An authenticated operator can check cold-start readiness without an interview.
  const service = new URL(req.url).searchParams.get("warm");
  if (service !== null) {
    if ((service !== "judge" && service !== "meet") || !managed(service))
      return new Response(null, { status: 400 });
    const start = Date.now();
    await wake(service);
    return Response.json({ service, readyMs: Date.now() - start });
  }
  const checks = await Promise.allSettled([
    idleCheck("judge"),
    idleCheck("meet"),
  ]);
  for (const check of checks) {
    if (check.status === "rejected") console.error("Idle check failed", check.reason?.message);
  }
  const result = checks.map((c) =>
    c.status === "fulfilled" ? c.value : "protected-error",
  );
  console.info("idle check judge/meet", result);
  return Response.json(result, {
    status: result.includes("protected-error") ? 503 : 200,
  });
}
