import type { Prisma } from "@prisma/client";
import { includedMinutes, personalPracticeMinutes } from "@/lib/ai/allowances";

// Keep unfinished attempts with answers available to finalize, even after expiry.
// Empty abandoned attempts stop appearing as resumable without deleting user data.
export function visiblePractice(now = Date.now()): Prisma.SessionWhereInput {
  return { OR: [
    { completedAt: { not: null } },
    { messages: { some: { role: "candidate", messageType: { in: ["message", "voice_answer"] } } } },
    ...[includedMinutes, 15, 30, personalPracticeMinutes].map(allowanceMinutes => ({
      allowanceMinutes, createdAt: { gt: new Date(now - allowanceMinutes * 60000) },
    })),
  ] };
}
