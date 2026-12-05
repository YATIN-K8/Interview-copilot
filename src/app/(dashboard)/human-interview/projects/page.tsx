// Server Component — fetches all project + summary data on the server
// before sending a single byte of HTML to the browser.
// No loading spinners, no useEffect, no client-side fetch on mount.
import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { listProjects, listRoles, listCandidates, listInterviewsByCandidate } from "@/lib/interviewer-db";
import HumanInterviewDashboardClient from "./HumanInterviewDashboardClient";
import type { ProjectSummary } from "@/lib/interviewer-client";

async function buildProjectSummary(projectId: string, projectName: string, company: string): Promise<ProjectSummary> {
  const roles = await listRoles(projectId);
  const roleSummaries = await Promise.all(
    roles.map(async (role) => {
      const candidates = await listCandidates(role.id);
      const interviewedFlags = await Promise.all(
        candidates.map(async (c) => {
          const ints = await listInterviewsByCandidate(c.id);
          return ints.length > 0;
        })
      );
      return {
        role_id: role.id,
        role_title: role.title,
        role_category: role.role_category,
        primary_segments: ((role.rubric as Record<string, unknown>)?.primary_segments as string[]) ?? [],
        funnel: {
          sourced: candidates.length,
          resume_parsed: candidates.filter((c) => c.parsed_resume !== null).length,
          shortlisted: candidates.filter((c) => (c.fit_score ?? 0) >= 60).length,
          interviewed: interviewedFlags.filter(Boolean).length,
        },
        top_candidates: candidates.slice(0, 5).map((c) => ({
          id: c.id,
          name: c.name,
          fit_score: c.fit_score,
          source: c.source,
          has_flags: (c.verification_flags?.length ?? 0) > 0,
        })),
      };
    })
  );

  return {
    project_id: projectId,
    project_name: projectName,
    company,
    roles: roleSummaries,
  };
}

export default async function HumanInterviewDashboard() {
  const user = await getAuthUser();
  if (!user) redirect("/login");
  let summaries: ProjectSummary[] = [];
  try {
    const projects = await listProjects(user.id);
    summaries = await Promise.all(
      projects.map((p) => buildProjectSummary(p.id, p.name, p.company))
    );
  } catch {
    // show empty state on DB error
  }

  return <HumanInterviewDashboardClient summaries={summaries} />;
}
