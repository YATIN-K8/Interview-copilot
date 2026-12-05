import { reserveUsage } from "@/lib/usage-admission";

export async function checkRateLimit(identifier: string): Promise<Response | null> {
  const delay = await reserveUsage(identifier, "api");
  return delay ? Response.json({ error: { code: "RATE_LIMITED", message: "Too many requests." } },
    { status: 429, headers: { "Retry-After": String(delay) } }) : null;
}
