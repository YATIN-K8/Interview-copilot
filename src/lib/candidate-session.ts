import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { TRPCError } from "@trpc/server";

const lifetime = 4 * 60 * 60;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function signature(sessionId: string, expires: number) {
  const key = process.env.NEXTAUTH_SECRET;
  if (!key) throw new Error("Candidate session signing is unavailable");
  return createHmac("sha256", key).update(JSON.stringify(["candidate-session-v1", sessionId, expires])).digest();
}

export async function grantCandidateSession(sessionId: string, invitationExpiry?: string) {
  if (!uuid.test(sessionId)) throw new Error("Invalid session");
  const now = Math.floor(Date.now() / 1000);
  const expires = Math.min(now + lifetime, invitationExpiry ? Math.floor(Date.parse(invitationExpiry) / 1000) : Infinity);
  if (!Number.isFinite(expires) || expires <= now) throw new TRPCError({ code: "FORBIDDEN", message: "This invitation has expired." });
  (await cookies()).set("candidate-" + sessionId, expires + "." + signature(sessionId, expires).toString("hex"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: expires - now,
  });
}

export async function hasCandidateSession(sessionId: unknown) {
  if (typeof sessionId !== "string" || !uuid.test(sessionId)) return false;
  const value = (await cookies()).get("candidate-" + sessionId)?.value;
  const match = value?.match(/^(\d{10})\.([0-9a-f]{64})$/);
  if (!match || Number(match[1]) <= Date.now() / 1000) return false;
  return timingSafeEqual(signature(sessionId, Number(match[1])), Buffer.from(match[2], "hex"));
}

export async function requireCandidateSession(sessionId: string) {
  if (!await hasCandidateSession(sessionId)) throw new TRPCError({ code: "FORBIDDEN", message: "Reopen your interview invitation to continue." });
}
