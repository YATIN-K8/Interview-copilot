import { createHash, randomUUID } from "node:crypto";
import { WebSocket } from "ws";

type RelayTicket = { sessionId: string; ownerId?: string; scopeId?: string; personal?: {speech:boolean} };
export type ChargeVoiceTurn = () => Promise<void>;
const noCharge: ChargeVoiceTurn = async () => {};

function limit(key: string, fallback: number) {
  const value = Number(process.env[key] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1) throw new Error("Invalid relay quota configuration");
  return value;
}

async function supabase(path: string, init: RequestInit) {
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!base || !key) throw new Error("Relay admission is unavailable");
  const response = await fetch(new URL("/rest/v1/" + path, base), {
    ...init, signal: AbortSignal.timeout(5000),
    headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
  });
  if (!response.ok) throw new Error("Relay admission is unavailable");
  return response;
}

export async function admitVoiceRelay(socket: WebSocket, ticket: RelayTicket, onDeadline?: (end: number) => void, drain?: () => Promise<void>): Promise<ChargeVoiceTurn | null> {
  if (process.env.NODE_ENV !== "production" && process.env.ENABLE_VOICE_RELAY_ADMISSION !== "1") return noCharge;
  const { sessionId, ownerId, scopeId } = ticket;
  if (!ownerId || !scopeId) {
    socket.close(1013, "Interview admission unavailable");
    return null;
  }

  const lease = randomUUID();
  const acquire = async (renew: boolean) => (await supabase("rpc/claim_voice_relay_lease", {
    method: "POST", body: JSON.stringify({
      p_scope: scopeId, p_session: sessionId, p_lease: lease,
      p_limit: limit("INTERVIEW_LIMIT_VOICE_CONCURRENCY", 4), p_renew: renew,
    }),
  })).json() as Promise<boolean>;
  const release = async () => {
    await supabase(`voice_relay_leases?lease_id=eq.${lease}&scope=eq.${scopeId}`, { method: "DELETE" }).catch(() => {});
  };

  try {
    if (!await acquire(false)) {
      socket.close(1013, "Interview capacity reached");
      return null;
    }
  } catch {
    socket.close(1013, "Interview admission unavailable");
    return null;
  }
  if (socket.readyState !== WebSocket.OPEN) {
    void release();
    return null;
  }
  let ms: number;
  try {
    ms = await (await supabase("rpc/interview_clock", {
      method: "POST", body: JSON.stringify({ p_session: sessionId }),
    })).json();
    if (!Number.isSafeInteger(ms) || ms < 0) throw new Error();
  } catch {
    void release();
    socket.close(1013, "Interview clock unavailable");
    return null;
  }
  let expired = false;
  const expire = async () => {
    if (expired) return;
    expired = true;
    if (ms && drain && socket.readyState === WebSocket.OPEN) await drain();
    if (socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "interview_complete" }));
    socket.close(1000, "Interview ended");
  };
  if (!ms || socket.readyState !== WebSocket.OPEN) {
    void release();
    expire();
    return null;
  }
  const end = performance.now() + ms;
  onDeadline?.(end);
  const timeout = setTimeout(expire, ms);
  const renewal = setInterval(() => {
    // Renewals occur every 20s on a 60s lease. Retry a transport failure
    // once within that lease. A replaced or denied lease is never retried.
    void acquire(true).catch(error => {
      if (socket.readyState !== WebSocket.OPEN || expired ||
          !(error instanceof TypeError || error?.name === "TimeoutError")) throw error;
      return acquire(true);
    }).then(ok => {
      if (!ok) socket.close(1013, "Interview connection replaced");
    }).catch(() => socket.close(1013, "Interview admission unavailable"));
  }, 20_000);
  renewal.unref();
  socket.once("close", () => { clearTimeout(timeout); clearInterval(renewal); void release(); });

  return async () => {
    if (performance.now() >= end) { expire(); throw new Error("Interview ended"); }
    // Personal model requests are charged by the app after checking the active binding.
    if (ticket.personal?.speech) return;
    try {
      const response = await supabase("rpc/reserve_interview_usage", {
        method: "POST", body: JSON.stringify({
          p_scope: createHash("sha256").update(ownerId).digest("hex"),
          p_feature: "voiceTurns", p_limit: limit("INTERVIEW_LIMIT_VOICE_TURNS", 300),
          p_units: 1, p_window: 86400,
        }),
      });
      if (await response.json() === 0) return;
      socket.close(1008, "Interview voice allowance reached");
    } catch {
      socket.close(1013, "Interview admission unavailable");
    }
    throw new Error("Interview voice turn not admitted");
  };
}
