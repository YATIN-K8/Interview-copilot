// Server Component wrapper — fetches candidate & interview data server-side
// so the room opens with data already available (no loading spinner for data).
import { getCandidate, getRole, getInterviewByCandidate } from "@/lib/interviewer-db";
import InterviewRoomClient from "./InterviewRoomClient";
import { notFound } from "next/navigation";

interface PageProps {
  params: { candidateId: string };
}

export default async function InterviewRoomPage({ params }: PageProps) {
  const { candidateId } = params;

  let prefetchedCandidate: Record<string, unknown> | null = null;
  let prefetchedInterview: Record<string, unknown> | null = null;

  try {
    const candidate = await getCandidate(candidateId);
    if (!candidate) return notFound();

    const [role, existingInterview] = await Promise.all([
      getRole(candidate.role_id),
      getInterviewByCandidate(candidateId),
    ]);

    prefetchedCandidate = {
      candidate: {
        id: candidate.id,
        name: candidate.name,
        email: candidate.email,
        source: candidate.source,
        created_at: candidate.created_at,
        resume_storage_path: candidate.resume_storage_path,
      },
      role: {
        id: role?.id ?? null,
        title: role?.title ?? null,
        category: role?.role_category ?? null,
        primary_segments: ((role?.rubric as Record<string, unknown>)?.primary_segments) ?? [],
      },
      fit_score: candidate.fit_score,
      claim_graph: candidate.claim_graph,
      verification_flags: candidate.verification_flags ?? [],
      interviews: [],
    };

    if (existingInterview) {
      prefetchedInterview = {
        id: existingInterview.id,
        candidate_id: existingInterview.candidate_id,
        status: existingInterview.status,
        transcript: existingInterview.transcript,
        interviewer_flags: existingInterview.interviewer_flags ?? [],
        scheduled_at: existingInterview.scheduled_at,
        completed_at: existingInterview.completed_at,
      };
    }
  } catch {
    // fall through — client will handle its own fetch/error
  }

  return (
    <InterviewRoomClient
      candidateId={candidateId}
      prefetchedCandidate={prefetchedCandidate}
      prefetchedInterview={prefetchedInterview}
    />
  );
}
