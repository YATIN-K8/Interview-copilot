import { HumanMeetRoom } from "@/components/human-interview/HumanMeetRoom";
import { meetFrontendOrigin, syncMeetReport } from "@/lib/human-meet";
import { getAuthUser } from "@/lib/auth";
import { canAccessCandidate, canAccessHumanInterview, getCandidate, getInterviewByCandidate, getRole } from "@/lib/interviewer-db";
import { notFound, redirect } from "next/navigation";

export default async function InterviewRoomPage({ params }: { params: Promise<{ candidateId: string }> }) {
  const user = await getAuthUser();
  if (!user) notFound();
  const candidate = await getCandidate((await params).candidateId);
  if (!candidate) notFound();
  const interview = await getInterviewByCandidate(candidate.id);
  const allowed = interview
    ? await canAccessHumanInterview(interview, user.id)
    : await canAccessCandidate(candidate, user.id);
  if (!allowed) notFound();
  if (interview?.status === "completed") redirect(`/human-interview/report/${interview.id}`);
  if (interview?.meet_room_slug && (await syncMeetReport(interview, user.id)).meet_report)
    redirect(`/human-interview/report/${interview.id}`);
  const role = await getRole(candidate.role_id);
  return <HumanMeetRoom meetOrigin={meetFrontendOrigin()} candidateId={candidate.id} roleTitle={role?.title} startRoom={!interview?.meet_room_slug} />;
}
