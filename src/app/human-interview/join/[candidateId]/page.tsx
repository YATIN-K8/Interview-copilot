import { meetFrontendOrigin } from "@/lib/human-meet";
import { HumanMeetRoom } from "@/components/human-interview/HumanMeetRoom";
import { getCandidate, getRole, getInterviewByCandidate } from "@/lib/interviewer-db";
import LegacyCandidateJoin from "./LegacyCandidateJoin";

export default async function CandidateJoin({params}: {params: Promise<{candidateId: string}>}) {
  const interview = await getInterviewByCandidate((await params).candidateId);
  if (!interview?.meet_room_slug) return <LegacyCandidateJoin />;
  const candidate = await getCandidate((await params).candidateId);
  const role = candidate && await getRole(candidate.role_id);
  return <HumanMeetRoom meetOrigin={meetFrontendOrigin()} candidateId={(await params).candidateId} guestSlug={interview.meet_room_slug}
    roleTitle={role?.title} />;
}
