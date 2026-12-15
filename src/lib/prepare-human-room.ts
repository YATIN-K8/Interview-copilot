type HumanRoom = { candidate_id: string; interviewer_url: string };
const pending = new Map<string, Promise<HumanRoom>>();

export class HumanRoomLaunchError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
  }
}

export function prepareHumanRoom(interviewId: string): Promise<HumanRoom> {
  const existing = pending.get(interviewId);
  if (existing !== undefined) return existing;

  const request = fetch("/api/interviewer/interview?action=quick-launch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ antifirm_interview_id: interviewId }),
  }).then(async response => {
    const data = await response.json();
    if (!response.ok) throw new HumanRoomLaunchError(data.error || "Could not open the interview room.", data.code);
    return data as HumanRoom;
  }).finally(() => pending.delete(interviewId));

  pending.set(interviewId, request);
  return request;
}

// Saving prepares the room while the interviewer chooses a mode. Opening
// Human Interview retries provisioning if Meet was unavailable during save.
export function nextStepForCreatedInterview(id: string) {
  void prepareHumanRoom(id).catch(error => console.warn("Interview room preparation failed", error));
  return `/interviews/${id}/edit?launch=choose`;
}
