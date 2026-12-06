/**
 * Antifirm Interviewer — Supabase DB Helpers
 * All DB access goes through this file. Uses the service role key
 * server-side so RLS is bypassed (safe because these are API routes only).
 */

import { createClient } from "@supabase/supabase-js";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface IProject {
  id: string;
  org_id: string | null;
  name: string;
  company: string;
  headcount: number;
  created_at: string;
}

export interface IRole {
  id: string;
  project_id: string;
  title: string;
  jd_raw: string;
  role_category: string;
  rubric: Record<string, unknown> | null;
  weights: Record<string, number>;
  created_at: string;
}

export interface ICandidate {
  id: string;
  role_id: string;
  name: string;
  email: string | null;
  source: string | null;
  fit_score: number | null;
  fit_score_breakdown: Record<string, number> | null;
  parsed_resume: Record<string, unknown> | null;
  claim_graph: Record<string, unknown> | null;
  verification_flags: unknown[];
  resume_uploaded: boolean;
  resume_storage_path: string | null;
  created_at: string;
}

export type MeetReport = {
  report: string;
  assessment: {score: number | null; summary: string; assessed: number; total: number; score_label?: string; completed_at?: string; coverage_note?: string} | null;
};

export interface IInterview {
  meet_report?: MeetReport | null;
  report_state?: "preparing" | "needs_review";
  source_interview_id?: string | null;
  meet_room_slug?: string | null;
  meet_host_user_id?: string | null;
  id: string;
  candidate_id: string;
  status: string;
  transcript: string;
  interviewer_flags: unknown[];
  segment_scores: Record<string, unknown> | null;
  recording_path: string | null;
  scheduled_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface IInterviewEvent {
  id: string;
  interview_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

// ── Client ────────────────────────────────────────────────────────────────────

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  if (!url || !key) throw new Error("Supabase env vars not configured");
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function reserveHumanInterview(sourceId: string, hostId: string, title: string, brief: string) {
  const { data, error } = await getServiceClient().rpc("reserve_human_interview", {
    source_id: sourceId, host_id: hostId, title, brief,
  }).single();
  if (error) throw new Error(error.message);
  const room = data as IInterview;
  if (room.meet_host_user_id === hostId) {
    const candidate = await getCandidate(room.candidate_id);
    const role = candidate && await getRole(candidate.role_id);
    if (role) {
      const { error } = await getServiceClient().from("interviewer_projects")
        .update({ org_id: hostId }).eq("id", role.project_id).is("org_id", null);
      if (error) throw new Error(error.message);
    }
  }
  return room;
}

// ── Projects ──────────────────────────────────────────────────────────────────

export async function listProjects(userId: string): Promise<IProject[]> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_projects")
    .select("*")
    .eq("org_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as IProject[];
}

export async function canAccessRole(role: IRole | null, userId: string) {
  return !!role && (await getProject(role.project_id))?.org_id === userId;
}

export async function canAccessCandidate(candidate: ICandidate | null, userId: string) {
  return !!candidate && canAccessRole(await getRole(candidate.role_id), userId);
}

export async function canAccessHumanInterview(interview: IInterview | null, userId: string) {
  if (!interview) return false;
  if (interview.meet_host_user_id) return interview.meet_host_user_id === userId;
  return canAccessCandidate(await getCandidate(interview.candidate_id), userId);
}

export async function createProject(body: {
  name: string;
  company: string;
  headcount: number;
  org_id?: string;
}): Promise<IProject> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_projects")
    .insert(body)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as IProject;
}

export async function getProject(id: string): Promise<IProject | null> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_projects")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as IProject;
}

// ── Roles ─────────────────────────────────────────────────────────────────────

export async function listRoles(projectId: string): Promise<IRole[]> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_roles")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as IRole[];
}

export async function createRole(body: {
  project_id: string;
  title: string;
  jd_raw: string;
  role_category: string;
  rubric: Record<string, unknown>;
  weights: Record<string, number>;
}): Promise<IRole> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_roles")
    .insert(body)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as IRole;
}

export async function getRole(id: string): Promise<IRole | null> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_roles")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as IRole;
}

// ── Candidates ────────────────────────────────────────────────────────────────

export async function listCandidates(roleId: string): Promise<ICandidate[]> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_candidates")
    .select("*,interviewer_interviews(id,status,created_at)")
    .order("created_at", { referencedTable: "interviewer_interviews", ascending: false })
    .order("id", { referencedTable: "interviewer_interviews", ascending: false })
    .limit(1, { referencedTable: "interviewer_interviews" })
    .eq("role_id", roleId)
    .order("fit_score", { ascending: false, nullsFirst: false });
  if (error) throw new Error(error.message);
  return data.map(({ interviewer_interviews: [latest], ...candidate }) => ({
    ...candidate, report_id: latest?.status === "completed" ? latest.id : null,
  })) as ICandidate[];
}

export async function createCandidate(body: {
  role_id: string;
  name: string;
  email?: string;
  source?: string;
}): Promise<ICandidate> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_candidates")
    .insert({ ...body, source: body.source ?? "manual" })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as ICandidate;
}

export async function getCandidate(id: string): Promise<ICandidate | null> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_candidates")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return null;
  return data as ICandidate;
}

export async function updateCandidate(
  id: string,
  updates: Partial<ICandidate>
): Promise<ICandidate> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_candidates")
    .update(updates)
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as ICandidate;
}

// ── Interviews ────────────────────────────────────────────────────────────────

export async function getInterviewByCandidate(
  candidateId: string
): Promise<IInterview | null> {
  const sb = getServiceClient();
  const { data } = await sb
    .from("interviewer_interviews")
    .select("*")
    .eq("candidate_id", candidateId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as IInterview) ?? null;
}

export async function humanReportForSource(sourceId: string, userId: string): Promise<IInterview | null> {
  const { data, error } = await getServiceClient().from("interviewer_interviews")
    .select("*").eq("source_interview_id", sourceId).eq("meet_host_user_id", userId)
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data as IInterview | null;
}

export async function getInterview(id: string): Promise<IInterview | null> {
  const sb = getServiceClient();
  const { data } = await sb
    .from("interviewer_interviews")
    .select("*")
    .eq("id", id)
    .single();
  return (data as IInterview) ?? null;
}

export async function upsertInterview(body: {
  candidate_id: string;
  status: string;
  scheduled_at: string;
  interviewer_flags?: unknown[];
  transcript?: string;
}): Promise<IInterview> {
  const sb = getServiceClient();
  const { data, error } = await sb.rpc("start_human_interview", {
    candidate: body.candidate_id,
    started_at: body.scheduled_at,
    initial_flags: body.interviewer_flags ?? [],
    initial_transcript: body.transcript ?? "",
  }).single();
  if (error) throw new Error(error.message);
  return data as IInterview;
}

export async function updateInterview(
  id: string,
  updates: Partial<IInterview>
): Promise<IInterview> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_interviews")
    .update(updates)
    .eq("id", id)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as IInterview;
}

export async function listInterviewsByCandidate(
  candidateId: string
): Promise<IInterview[]> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_interviews")
    .select("*")
    .eq("candidate_id", candidateId);
  if (error) return [];
  return data as IInterview[];
}

// ── Interview Events ───────────────────────────────────────────────────────────

export async function publishEvent(body: {
  interview_id: string;
  event_type: string;
  payload: Record<string, unknown>;
}): Promise<IInterviewEvent> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_events")
    .insert(body)
    .select()
    .single();
  if (error) throw new Error(error.message);

  // Mutate interview state based on event
  await _applyEventSideEffects(body);

  return data as IInterviewEvent;
}

export async function listEvents(
  interviewId: string
): Promise<IInterviewEvent[]> {
  const sb = getServiceClient();
  const { data, error } = await sb
    .from("interviewer_events")
    .select("*")
    .eq("interview_id", interviewId)
    .order("created_at", { ascending: true });
  if (error) return [];
  return data as IInterviewEvent[];
}

async function _applyEventSideEffects(event: {
  interview_id: string;
  event_type: string;
  payload: Record<string, unknown>;
}) {
  const sb = getServiceClient();
  const { data: interview } = await sb
    .from("interviewer_interviews")
    .select("transcript, interviewer_flags, candidate_id")
    .eq("id", event.interview_id)
    .single();
  if (!interview) return;

  if (event.event_type === "transcript_segment") {
    const speaker = (event.payload.speaker as string) ?? "unknown";
    const text = (event.payload.text as string) ?? "";
    if (text) {
      const line = `${speaker.charAt(0).toUpperCase() + speaker.slice(1)}: ${text}\n`;
      await sb
        .from("interviewer_interviews")
        .update({ transcript: (interview.transcript ?? "") + line })
        .eq("id", event.interview_id);
    }
  } else if (event.event_type === "interviewer_flag") {
    const flags = [...((interview.interviewer_flags as unknown[]) ?? [])];
    flags.push({
      question: event.payload.question ?? "General",
      reason: event.payload.reason ?? "other",
      timestamp: event.payload.timestamp ?? new Date().toISOString(),
      transcript_snapshot: event.payload.transcript_snapshot ?? "",
    });
    await sb
      .from("interviewer_interviews")
      .update({ interviewer_flags: flags })
      .eq("id", event.interview_id);
    // Also append to candidate verification_flags
    const { data: cand } = await sb
      .from("interviewer_candidates")
      .select("verification_flags")
      .eq("id", interview.candidate_id)
      .single();
    if (cand) {
      const cf = [...((cand.verification_flags as unknown[]) ?? [])];
      cf.push({
        source: "interview_flag",
        reason: event.payload.reason ?? "other",
        details: `Flagged: '${event.payload.transcript_snapshot ?? ""}'`,
      });
      await sb
        .from("interviewer_candidates")
        .update({ verification_flags: cf })
        .eq("id", interview.candidate_id);
    }
  }
}

export async function getManualHumanInterview(host: string, launch: string) {
  const { data, error } = await getServiceClient().from("interviewer_interviews")
    .select("id").eq("meet_host_user_id", host).eq("manual_launch_id", launch).maybeSingle();
  if (error) throw error;
  return data;
}

export async function reserveManualHumanInterview(input: {
  p_host: string; p_launch: string; p_title: string; p_role: string; p_jd: string;
  p_rubric: Record<string, unknown>; p_candidate: string; p_email: string | null;
}) {
  const { data, error } = await getServiceClient().rpc("reserve_manual_human_interview", input);
  if (error) throw error;
  return data as { interview: IInterview; projectId: string; roleId: string };
}
