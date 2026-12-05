export type ReserveApiUsage = (scope: string, feature: "api") => Promise<number>;

async function defaultReserve(scope: string, feature: "api"): Promise<number> {
  const { reserveUsage } = await import("@/lib/usage-admission");
  return reserveUsage(scope, feature);
}

/**
 * Checks per-API-key rate limits via Supabase usage admission and returns a
 * standardized 429 Response when the current window quota is exceeded.
 */
export async function checkRateLimit(
  identifier: string,
  reserve: ReserveApiUsage = defaultReserve,
): Promise<Response | null> {
  const delay = await reserve(identifier, "api");
  if (!delay) return null;

  const limit = Number(process.env.INTERVIEW_LIMIT_API || 60);
  const reset = Math.ceil(Date.now() / 1000) + delay;
  return Response.json(
    {
      error: {
        code: "RATE_LIMITED",
        message: `Too many requests. Retry after ${delay}s.`,
        retry_after: delay,
      },
    },
    {
      status: 429,
      headers: {
        "Retry-After": String(delay),
        "X-RateLimit-Limit": String(limit),
        "X-RateLimit-Remaining": "0",
        "X-RateLimit-Reset": String(reset),
      },
    },
  );
}
