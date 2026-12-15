import { createHmac, timingSafeEqual } from "node:crypto";

type RelayPurpose = "interview" | "mic_test";

interface VoiceRelayTicket {
  sessionId: string;
  purpose: RelayPurpose;
  expiresAt: number;
  context?: unknown;
  ownerId?: string;
  scopeId?: string;
  personal?: { speech: boolean };
}

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest();
}

export function issueVoiceRelayTicket(
  sessionId: string,
  purpose: RelayPurpose,
  secret: string,
  context?: unknown,
  admission?: { ownerId: string; scopeId: string; personal?: {speech:boolean} },
) {
  const expiresAt = Date.now() + (purpose === "mic_test" ? 5 : 10) * 60_000;
  const payload = Buffer.from(JSON.stringify({ sessionId, purpose, expiresAt, context, ...admission })).toString("base64url");
  return `${payload}.${signature(payload, secret).toString("base64url")}`;
}

export function verifyVoiceRelayTicket(ticket: unknown, purpose: RelayPurpose, secret: string) {
  if (typeof ticket !== "string") return null;
  const [payload, encodedSignature, extra] = ticket.split(".");
  if (!payload || !encodedSignature || extra !== undefined) return null;
  const decodedSignature = Buffer.from(encodedSignature, "base64url");
  const expected = signature(payload, secret);
  if (decodedSignature.length !== expected.length || !timingSafeEqual(decodedSignature, expected)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as VoiceRelayTicket;
    if (data.purpose !== purpose || !data.sessionId || data.expiresAt <= Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}
