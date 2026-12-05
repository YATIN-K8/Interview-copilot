import { redirect } from "next/navigation";
import { getAuthUser } from "@/lib/auth";
import { canAccessHumanInterview, getInterview } from "@/lib/interviewer-db";
import Link from "next/link";
import { InterviewResults } from "@/components/interview/interview-results";
export const dynamic = "force-dynamic";

export default async function ReportPage({ params }: { params: { id: string } }) {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  const human = await getInterview(params.id);
  if (human && await canAccessHumanInterview(human, user.id)) {
    redirect(human.status === "completed"
      ? `/human-interview/report/${human.id}`
      : `/human-interview/interview/${human.candidate_id}`);
  }
  return (
    <main className="mx-auto max-w-5xl space-y-6 p-8">
      <Link href="/" className="underline">
        All interviews
      </Link>
      <InterviewResults interviewId={params.id} />
    </main>
  );
}
