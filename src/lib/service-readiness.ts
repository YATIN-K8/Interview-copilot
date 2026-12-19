type Service = "judge" | "meet";
const recent = new Map<Service, number>();
const waiting = new Map<Service, Promise<void>>();

// Retry only readiness checks. A room creation or code submission must never be replayed.
async function poll(service: Service, invite?: string, signal?: AbortSignal) {
  const deadline = Date.now() + (service === "meet" ? 480000 : 300000);
  let failures = 0;
  while (Date.now() < deadline) {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(Math.max(1, Math.min(60000, deadline - Date.now())));
    let status: number;
    try {
      const response = await fetch(invite ?? "/api/training/warm?service=" + service, {
        method: invite ? "HEAD" : "POST",
        headers: invite ? { "X-Room-Readiness": "1" } : undefined,
        cache: "no-store",
        redirect: "error",
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      status = response.status;
    } catch (error) {
      signal?.throwIfAborted();
      if (!(error instanceof TypeError) && !timeout.aborted) throw error;
      status = 504;
    }
    if (status === 204) return;
    if (status === 202) failures = 0;
    else if ([500, 502, 503, 504].includes(status)) {
      if (++failures >= 4) break;
    } else if (status === 429) {
      throw Error("Too many startup attempts. Please try again in a minute.");
    } else {
      throw Error("Cannot prepare this service. Check your access and try again.");
    }
    const delay = Math.min(3000, deadline - Date.now());
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
  }
  throw Error("Startup is taking longer than expected. Please retry.");
}

function enabled(service: Service) {
  return process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND?.split(",").includes(service);
}

export function waitForService(service: Service) {
  if (!enabled(service) || Date.now() - (recent.get(service) ?? -Infinity) < 60000)
    return Promise.resolve();
  const pending = waiting.get(service);
  if (pending) return pending;
  const request = poll(service)
    .then(() => { recent.set(service, Date.now()); })
    .finally(() => waiting.delete(service));
  waiting.set(service, request);
  return request;
}

// Guests must use their own invitation, never a cached owner authorization.
export async function waitForInvite(origin: string, slug: string, id: string, signal: AbortSignal) {
  if (!enabled("meet") || origin !== window.location.origin + "/meet") return;
  const path = "/meet/" + encodeURIComponent(slug) + "?interview=" + encodeURIComponent(id);
  await poll("meet", path, signal);
}
