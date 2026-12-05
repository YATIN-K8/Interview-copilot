import { notFound } from "next/navigation";
import { syncMeetReport } from "@/lib/human-meet";
import { getAuthUser } from "@/lib/auth";
import { canAccessHumanInterview, getInterview, getCandidate, getRole } from "@/lib/interviewer-db";

type Dimension = { score: number | null; reasoning: string; evidence: string[] };

export default async function HumanInterviewReport({ params }: { params: { interviewId: string } }) {
  const user = await getAuthUser();
  if (!user) notFound();
  const record = await getInterview(params.interviewId);
  if (!record || !await canAccessHumanInterview(record, user.id)) notFound();
  const interview = record.meet_room_slug && record.status !== "completed" ? await syncMeetReport(record, user.id) : record;
  if (interview.status !== "completed") notFound();
  const saved = interview.meet_report;
  const candidate = await getCandidate(interview.candidate_id);
  const role = candidate && await getRole(candidate.role_id);
  return (
    <main className="mx-auto max-w-3xl space-y-6 p-8">
      <header><h1 className="text-3xl font-semibold">Interview report</h1>
        <p>{candidate?.name} · {role?.title}</p></header>
      {saved && <>
        {saved.assessment && <section aria-label="Assessment" className="space-y-2">
          <h2 className="text-2xl font-semibold">{saved.assessment.score === null ? saved.assessment.score_label || "Insufficient evidence to score" : `Interview score · ${saved.assessment.score}/5`}</h2>
          <p>{saved.assessment.summary}</p>
          <small>{saved.assessment.assessed} of {saved.assessment.total} criteria assessed. {saved.assessment.coverage_note}</small>
        </section>}
        <details open><summary>Full interview report</summary><p className="mt-3 whitespace-pre-wrap">{saved.report}</p></details>
      </>}
      {!saved && Object.entries(interview.segment_scores ?? {}).map(([key, value]) => {
        const dimension = value as Dimension;
        return <section key={key} className="space-y-2 rounded-lg border p-4">
          <h2 className="font-semibold capitalize">{key.replaceAll("_", " ")} · {dimension.score == null ? "Insufficient evidence" : dimension.score + "/100"}</h2>
          <p>{dimension.reasoning}</p>
          {dimension.evidence?.map((quote, index) => <blockquote className="border-l-2 pl-3" key={index}>{quote}</blockquote>)}
        </section>;
      })}
      <details><summary>Interview transcript</summary><p className="mt-3 whitespace-pre-wrap">{interview.transcript}</p></details>
    </main>
  );
}
