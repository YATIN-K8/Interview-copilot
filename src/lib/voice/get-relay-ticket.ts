export async function getVoiceRelayTicket(
  interviewId: string,
  sessionId: string,
  purpose: "interview" | "mic_test",
) {
  const response = await fetch("/api/voice/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ interviewId, sessionId, purpose }),
    signal: AbortSignal.timeout(8000),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || typeof body?.ticket !== "string") {
    throw new Error(body?.error || "Could not open the interview session.");
  }
  return body.ticket as string;
}
