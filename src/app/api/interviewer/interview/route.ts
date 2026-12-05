import { serverTrpc } from "@/lib/trpc/server";
import { currentHost, prepareMeet, hostResponse, syncMeetReport } from "@/lib/human-meet";
import { NextRequest, NextResponse } from "next/server";
import {
  getCandidate,
  humanReportForSource,
  canAccessCandidate,
  canAccessHumanInterview,
  getRole,
  getInterview,
  getInterviewByCandidate,
  upsertInterview,
  updateInterview,
  updateCandidate,
  reserveHumanInterview,
  createProject,
  createRole,
  createCandidate,
  publishEvent,
  listEvents,
} from "@/lib/interviewer-db";
import { analyzeJD, generateCopilotQuestions, evaluateInterview } from "@/lib/interviewer-ai";

// POST /api/interviewer/interview?action=start
// POST /api/interviewer/interview?action=quick-launch
// POST /api/interviewer/interview?action=suggest&interview_id=...
// POST /api/interviewer/interview?action=flag&interview_id=...
// POST /api/interviewer/interview?action=complete&interview_id=...
// POST /api/interviewer/interview?action=event&interview_id=...
// GET  /api/interviewer/interview?candidate_id=...
// GET  /api/interviewer/interview?interview_id=...&list_events=true

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const userId = await currentHost();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const candidateId = searchParams.get("candidate_id");
  const interviewId = searchParams.get("interview_id");
  const listEventsFlag = searchParams.get("list_events");

  try {
    const sourceId = searchParams.get("source_id");
    if (sourceId) {
      const room = await humanReportForSource(sourceId, userId);
      if (!room) return NextResponse.json({ report_id: null });
      const saved = await syncMeetReport(room, userId);
      return NextResponse.json({ report_id: saved.meet_report ? saved.id : null, state: saved.report_state ?? "active" });
    }
    if (interviewId && !await canAccessHumanInterview(await getInterview(interviewId), userId))
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (interviewId && listEventsFlag) {
      const events = await listEvents(interviewId);
      return NextResponse.json(events);
    }
    if (interviewId) {
      const interview = await getInterview(interviewId);
      if (!interview) return NextResponse.json({ error: "Not found" }, { status: 404 });
      return NextResponse.json(interview);
    }
    if (candidateId) {
      const interview = await getInterviewByCandidate(candidateId);
      if (!interview || !await canAccessHumanInterview(interview, userId)) return NextResponse.json({ error: "No interview found" }, { status: 404 });
      return NextResponse.json({
        id: interview.id,
        candidate_id: interview.candidate_id,
        status: interview.status,
        transcript: interview.transcript,
        interviewer_flags: interview.interviewer_flags ?? [],
        segment_scores: interview.segment_scores,
        scheduled_at: interview.scheduled_at,
        completed_at: interview.completed_at,
      });
    }
    return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");
  const userId = await currentHost();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    if (action === "saved-report") {
      const { candidate_id } = await req.json();
      const interview = await getInterviewByCandidate(candidate_id);
      if (!interview || !await canAccessHumanInterview(interview, userId))
        return NextResponse.json({ error: "Interview unavailable" }, { status: 404 });
      const saved = await syncMeetReport(interview, userId);
      return NextResponse.json({ state: saved.report_state, report_url: saved.meet_report ? `/human-interview/report/${saved.id}` : null });
    }
    if (action === "start" || action === "open-meet") {
      const { candidate_id } = await req.json();
      const candidate = await getCandidate(candidate_id);
      if (!candidate) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
      const existing = await getInterviewByCandidate(candidate.id);
      if (existing ? !await canAccessHumanInterview(existing, userId) : !await canAccessCandidate(candidate, userId))
        return NextResponse.json({ error: "Interview unavailable" }, { status: 403 });
      if (action === "open-meet" && !existing?.meet_room_slug)
        return NextResponse.json({ error: "This interview has no linked Meet room." }, { status: 404 });
      const interview = existing ?? await upsertInterview({
        candidate_id, status: "in_progress", scheduled_at: new Date().toISOString(),
      });
      const role = await getRole(candidate.role_id);
      const source = interview.source_interview_id
        ? await (await serverTrpc()).interview.getById({ id: interview.source_interview_id })
        : null;
      const brief = source ? [source.title, source.description, source.objective].filter(Boolean).join("\n")
        : role?.jd_raw || role?.title || "Human interview";
      const meet = await prepareMeet(interview, brief, userId, source?.questions.map((q: { text: string }) => q.text));
      return hostResponse({ id: interview.id, candidate_id, status: interview.status,
        scheduled_at: interview.scheduled_at, role_title: role?.title, meet_room_slug: meet.slug }, meet.cookies);
    }

    // ── Quick Launch (from Aural.ai mode modal) ───────────────────────────────
    if (action === "quick-launch") {
      const body = await req.json();
      const { aural_interview_id, interview_title, candidate_name, candidate_email, role_title, job_description } = body;

      if (aural_interview_id) {
        const api = await serverTrpc();
        const source = await api.interview.getById({ id: aural_interview_id });
        const brief = [source.title, source.description, source.objective].filter(Boolean).join("\n");
        const room = await reserveHumanInterview(source.id, userId, source.title, brief);
        if (room.meet_host_user_id !== userId)
          return NextResponse.json({ error: "Another interviewer hosts this room." }, { status: 403 });
        const meet = await prepareMeet(room, brief, userId, source.questions.map((q: { text: string }) => q.text));
        return hostResponse({
          meet_room_slug: meet.slug, candidate_id: room.candidate_id, interview_id: room.id,
          interviewer_url: `/human-interview/interview/${room.candidate_id}`,
          candidate_join_url: `/human-interview/join/${room.candidate_id}`,
        }, meet.cookies);
      }

      const project = await createProject({
        name: interview_title ?? "Interview",
        company: "Aural.ai",
        headcount: 1,
        org_id: userId,
      });

      let rubric: Record<string, unknown> = {
        must_haves: [],
        preferred: [],
        min_experience_years: 0,
        domain: role_title ?? interview_title,
        role_category: "technical",
        key_skills: [],
        primary_segments: ["Technical / Domain Knowledge", "Communication"],
        extraction_confidence: 0.5,
        jd_text: job_description ?? "",
      };

      if (typeof job_description === "string" && job_description.trim().length >= 20) {
        try {
          const analyzed = await analyzeJD(
            job_description,
            role_title ?? interview_title ?? "Role",
          );
          rubric = analyzed.rubric as unknown as Record<string, unknown>;
        } catch (err) {
          console.warn("[quick-launch] analyzeJD fallback to simpleRubric:", err);
        }
      }

      const role = await createRole({
        project_id: project.id,
        title: role_title ?? interview_title ?? "Role",
        jd_raw: job_description ?? "",
        role_category: String(rubric.role_category ?? "technical"),
        rubric,
        weights: { "Skill Relevance": 30, "Project Relevance": 30, "Experience Relevance": 40 },
      });

      const candidate = await createCandidate({
        role_id: role.id,
        name: candidate_name ?? "Candidate",
        email: candidate_email,
        source: "aural_ai",
      });

      const interview = await upsertInterview({
        candidate_id: candidate.id,
        status: "in_progress",
        scheduled_at: new Date().toISOString(),
        interviewer_flags: [],
        transcript: "",
      });

      const meet = await prepareMeet(interview, job_description || role.title, userId);
      return hostResponse(
        {
          meet_room_slug: meet.slug,
          candidate_id: candidate.id,
          interview_id: interview.id,
          project_id: project.id,
          role_id: role.id,
          interviewer_url: `/human-interview/interview/${candidate.id}`,
          candidate_join_url: `/human-interview/join/${candidate.id}`,
        },
        meet.cookies, 201
      );
    }

    const targetId = searchParams.get("interview_id");
    if (targetId && !await canAccessHumanInterview(await getInterview(targetId), userId)) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    // ── Copilot Suggest ───────────────────────────────────────────────────────
    if (action === "suggest") {
      const interviewId = searchParams.get("interview_id");
      if (!interviewId) return NextResponse.json({ error: "interview_id required" }, { status: 400 });

      const body = await req.json();
      const interview = await getInterview(interviewId);
      if (!interview) return NextResponse.json({ error: "Interview not found" }, { status: 404 });

      const candidate = await getCandidate(interview.candidate_id);
      if (!candidate) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });

      const role = await getRole(candidate.role_id);
      if (!role) return NextResponse.json({ error: "Role not found" }, { status: 404 });

      const suggestions = await generateCopilotQuestions(
        body.current_section ?? "common_core",
        role.role_category,
        { ...role.rubric, jd_text: role.jd_raw },
        (candidate.parsed_resume ?? {}) as Record<string, unknown>,
        body.transcript ?? ""
      );

      return NextResponse.json({ suggestions });
    }

    // ── Flag Answer ───────────────────────────────────────────────────────────
    if (action === "flag") {
      const interviewId = searchParams.get("interview_id");
      if (!interviewId) return NextResponse.json({ error: "interview_id required" }, { status: 400 });

      const body = await req.json();
      await publishEvent({
        interview_id: interviewId,
        event_type: "interviewer_flag",
        payload: {
          question: body.question ?? "General",
          reason: body.reason ?? "other",
          timestamp: body.timestamp ?? new Date().toISOString(),
          transcript_snapshot: body.transcript_snapshot ?? "",
        },
      });
      return NextResponse.json({ status: "flagged" });
    }

    // ── Complete Interview ────────────────────────────────────────────────────
    if (action === "complete") {
      const interviewId = searchParams.get("interview_id");
      if (!interviewId) return NextResponse.json({ error: "interview_id required" }, { status: 400 });

      const body = await req.json();
      const interview = await getInterview(interviewId);
      if (!interview) return NextResponse.json({ error: "Interview not found" }, { status: 404 });

      const candidate = await getCandidate(interview.candidate_id);
      if (!candidate) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });

      const role = await getRole(candidate.role_id);
      if (!role) return NextResponse.json({ error: "Role not found" }, { status: 404 });

      if (interview.meet_room_slug) {
        const saved = await syncMeetReport(interview, userId);
        if (!saved.meet_report) return NextResponse.json({ error: "Finish the interview in Meet." }, { status: 409 });
        return NextResponse.json(saved);
      }

      // Score the interview
      const evaluation = await evaluateInterview(
        { ...role.rubric, jd_text: role.jd_raw },
        (candidate.parsed_resume ?? {}) as Record<string, unknown>,
        (interview.interviewer_flags as unknown[]) ?? [],
        body.transcript ?? ""
      );

      const segmentScores: Record<string, unknown> = {};
      const segments = ["technical_domain_knowledge", "project_depth_ownership", "problem_solving", "claim_validation", "communication"] as const;
      for (const seg of segments) {
        segmentScores[seg] = {
          score: evaluation[seg].score,
          reasoning: evaluation[seg].reasoning,
          evidence: evaluation[seg].evidence,
        };
      }

      // Update interview
      const updated = await updateInterview(interviewId, {
        status: "completed",
        transcript: body.transcript ?? "",
        segment_scores: segmentScores,
        completed_at: new Date().toISOString(),
      });

      // Update candidate claim graph
      if (evaluation.claim_updates?.length) {
        const claimGraph = { ...((candidate.claim_graph as Record<string, unknown>) ?? {}) };
        for (const cu of evaluation.claim_updates) {
          const cid = cu.claim_id;
          if (cid && claimGraph[cid]) {
            const claim = claimGraph[cid] as Record<string, unknown>;
            const sources = (claim.evidence_sources as Record<string, unknown>) ?? {};
            sources.interview = cu.interview_validated;
            claim.evidence_sources = sources;
            const currentConf = (claim.confidence as number) ?? 1.0;
            claim.confidence = Math.max(0, Math.min(1, currentConf + (cu.confidence_adjustment ?? 0)));
            claimGraph[cid] = claim;
          }
        }
        await updateCandidate(interview.candidate_id, { claim_graph: claimGraph });
      }

      return NextResponse.json({
        id: updated.id,
        candidate_id: updated.candidate_id,
        status: updated.status,
        segment_scores: segmentScores,
        interviewer_flags: updated.interviewer_flags ?? [],
        completed_at: updated.completed_at,
      });
    }

    // ── Publish Event ─────────────────────────────────────────────────────────
    if (action === "event") {
      const interviewId = searchParams.get("interview_id");
      if (!interviewId) return NextResponse.json({ error: "interview_id required" }, { status: 400 });

      const body = await req.json();
      const event = await publishEvent({
        interview_id: interviewId,
        event_type: body.event_type,
        payload: body.payload ?? {},
      });
      return NextResponse.json(event, { status: 201 });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
