import { waitForService } from "./service-readiness";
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

  const request = waitForService("meet").then(() => fetch("/api/interviewer/interview?action=quick-launch", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ antifirm_interview_id: interviewId }),
  })).then(async response => {
    const data = await response.json();
    if (!response.ok) throw new HumanRoomLaunchError(data.error || "Could not open the interview room.", data.code);
    return data as HumanRoom;
  }).finally(() => pending.delete(interviewId));

  pending.set(interviewId, request);
  return request;
}

// The mode picker warms Meet on human selection. Only Launch provisions a room.
export function nextStepForCreatedInterview(id: string) {
  return `/interviews/${id}/edit?launch=choose`;
}
