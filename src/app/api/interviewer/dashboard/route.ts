import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import {
  listInterviewsByCandidate,
  getProject,
  listRoles,
  listCandidates,
  getCandidate,
  canAccessCandidate,
  getRole,
} from "@/lib/interviewer-db";
import { listProjects } from "@/lib/interviewer-db";

// GET /api/interviewer/dashboard?project_id=...
// GET /api/interviewer/dashboard?candidate_id=...

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const projectId = searchParams.get("project_id");
  const candidateId = searchParams.get("candidate_id");

  try {
    // ── Full candidate view ───────────────────────────────────────────────────
    if (candidateId) {
      const candidate = await getCandidate(candidateId);
      if (!candidate || !await canAccessCandidate(candidate, user.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

      const role = await getRole(candidate.role_id);
      const interviews = await listInterviewsByCandidate(candidateId);

      return NextResponse.json({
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
          primary_segments:
            (role?.rubric as Record<string, unknown>)
              ?.primary_segments ?? [],
        },
        fit_score: candidate.fit_score,
        fit_score_breakdown: candidate.fit_score_breakdown,
        claim_graph: candidate.claim_graph,
        verification_flags: candidate.verification_flags ?? [],
        interviews: interviews.map((i) => ({
          id: i.id,
          status: i.status,
          segment_scores: i.segment_scores,
          transcript: i.transcript,
          interviewer_flags: i.interviewer_flags ?? [],
          completed_at: i.completed_at,
          has_recording: Boolean(i.recording_path),
        })),
      });
    }

    // ── Project summary ───────────────────────────────────────────────────────
    if (projectId) {
      const project = await getProject(projectId);
      if (!project || project.org_id !== user.id) return NextResponse.json({ error: "Not found" }, { status: 404 });

      const roles = await listRoles(projectId);
      const roleSummaries = await Promise.all(
        roles.map(async (role) => {
          const candidates = await listCandidates(role.id);
          const total = candidates.length;
          const screened = candidates.filter((c) => c.parsed_resume !== null).length;
          const shortlisted = candidates.filter((c) => (c.fit_score ?? 0) >= 60).length;
          const interviewedCands = await Promise.all(
            candidates.map(async (c) => {
              const ints = await listInterviewsByCandidate(c.id);
              return ints.length > 0;
            })
          );
          const interviewed = interviewedCands.filter(Boolean).length;

          return {
            role_id: role.id,
            role_title: role.title,
            role_category: role.role_category,
            primary_segments:
              (role.rubric as Record<string, unknown>)?.primary_segments ?? [],
            funnel: { sourced: total, resume_parsed: screened, shortlisted, interviewed },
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

      return NextResponse.json({
        project_id: project.id,
        project_name: project.name,
        company: project.company,
        roles: roleSummaries,
      });
    }

    // ── List all projects ─────────────────────────────────────────────────────
    const projects = await listProjects(user.id);
    return NextResponse.json(projects);
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
