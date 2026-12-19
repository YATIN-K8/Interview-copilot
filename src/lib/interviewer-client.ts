/**
 * Antifirm Interviewer — Frontend API Client (TypeScript)
 * All calls go to Next.js API routes at /api/interviewer/*
 * Replaces the old Axios client that pointed to localhost:8000
 */

import { waitForService } from "./service-readiness";
import type { IInterview } from "./interviewer-db";
import type { analyzeJD } from "./interviewer-ai";

const BASE = "/api/interviewer";

// ── In-memory cache (read-only calls, 60s TTL) ────────────────────────────────
const _cache = new Map<string, { data: unknown; ts: number }>();
const CACHE_TTL_MS = 60_000;

function getCached<T>(key: string): T | null {
  const hit = _cache.get(key);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) return hit.data as T;
  return null;
}
export interface CandidateFullData {
  candidate: Pick<ICandidate, "name" | "email" | "source">;
  role: { title: string | null; primary_segments: string[] } | null;
  fit_score: number | null;
  fit_score_breakdown: Record<string, number> | null;
  claim_graph: Record<string, { text: string; confidence: number; evidence_sources?: { resume?: boolean; external_profile?: boolean } }> | null;
  verification_flags: unknown[];
}

function setCached(key: string, data: unknown) {
  _cache.set(key, { data, ts: Date.now() });
}
function bustCache(...prefixes: string[]) {
  Array.from(_cache.keys()).forEach((key) => {
    if (prefixes.some((p) => key.startsWith(p))) _cache.delete(key);
  });
}

async function call<T>(url: string, options?: RequestInit): Promise<T> {
  if (url === BASE + "/interview?action=start" || url === BASE + "/interview?action=quick-launch")
    await waitForService("meet");
  const res = await fetch(url, options);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error ?? err.detail ?? `HTTP ${res.status}`);
  }
  return res.json();
}

async function cachedCall<T>(url: string): Promise<T> {
  const hit = getCached<T>(url);
  if (hit !== null) return hit;
  const data = await call<T>(url);
  setCached(url, data);
  return data;
}

export interface IProject {
  id: string; name: string; company: string; headcount: number; created_at: string;
}
export interface IRole {
  id: string; project_id: string; title: string; role_category: string;
  rubric: Record<string, unknown> | null; weights: Record<string, number>; created_at: string;
}
export interface ICandidate {
  report_id?: string | null;
  id: string; name: string; email: string | null; source: string | null;
  fit_score: number | null; fit_score_breakdown: Record<string, number> | null;
  verification_flags: unknown[]; created_at: string; resume_uploaded?: boolean;
}
export interface SuggestedQuestion {
  question: string; reason: string; skill_tested: string; priority: number; question_type: string;
}
export interface FunnelStep { sourced: number; resume_parsed: number; shortlisted: number; interviewed: number; }
export interface RoleSummary {
  role_id: string; role_title: string; role_category: string; primary_segments: string[];
  funnel: FunnelStep;
  top_candidates: { id: string; name: string; fit_score: number | null; source: string | null; has_flags: boolean }[];
}
export interface ProjectSummary {
  project_id: string; project_name: string; company: string; roles: RoleSummary[];
}

export const apiClient = {
  // ── Projects ────────────────────────────────────────────────────────────────
  getProjects: () =>
    cachedCall<IProject[]>(`${BASE}/jd`),
  createProject: async (body: { name: string; company: string; headcount: number }) => {
    const result = await call<IProject>(`${BASE}/jd`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    bustCache(`${BASE}/jd`);
    return result;
  },

  // ── Roles ───────────────────────────────────────────────────────────────────
  getRoles: (projectId: string) =>
    cachedCall<IRole[]>(`${BASE}/jd/projects/${projectId}/roles`),
  createRole: async (projectId: string, body: { title: string; jd_text: string; weights?: Record<string, number> }) => {
    const result = await call<IRole>(`${BASE}/jd/projects/${projectId}/roles`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    bustCache(`${BASE}/jd/projects/${projectId}`, `${BASE}/jd`);
    return result;
  },

  // ── JD Analysis ─────────────────────────────────────────────────────────────
  analyzeJD: (jd_text: string, role_title: string) =>
    call<Awaited<ReturnType<typeof analyzeJD>>>(`${BASE}/jd`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jd_text, role_title }) }),

  // ── Candidates ──────────────────────────────────────────────────────────────
  getCandidates: (roleId: string) =>
    cachedCall<ICandidate[]>(`${BASE}/resume?role_id=${roleId}`),
  addCandidate: async (body: { role_id: string; name: string; email?: string; source?: string }) => {
    const result = await call<ICandidate>(`${BASE}/resume`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    bustCache(`${BASE}/resume?role_id=${body.role_id}`);
    return result;
  },
  uploadResume: async (candidateId: string, file: File) => {
    const form = new FormData(); form.append("file", file);
    const result = await call<{ total_claims: number; claims_with_evidence: number }>(`${BASE}/resume?action=upload&candidate_id=${candidateId}`, { method: "POST", body: form });
    bustCache(`${BASE}/resume?`, `${BASE}/dashboard?`);
    return result;
  },
  scoreCandidate: async (candidateId: string) => {
    const result = await call(`${BASE}/resume?action=score&candidate_id=${candidateId}`, { method: "POST" });
    bustCache(`${BASE}/resume?`, `${BASE}/dashboard?`);
    return result;
  },
  getCandidate: (candidateId: string) =>
    cachedCall(`${BASE}/resume?candidate_id=${candidateId}`),
  getCandidateReport: (candidateId: string) =>
    cachedCall(`${BASE}/dashboard?candidate_id=${candidateId}`),

  // ── Dashboard ───────────────────────────────────────────────────────────────
  getProjectSummary: (projectId: string) =>
    cachedCall<ProjectSummary>(`${BASE}/dashboard?project_id=${projectId}`),
  getCandidateFull: (candidateId: string) =>
    cachedCall(`${BASE}/dashboard?candidate_id=${candidateId}`),

  // ── Interview & Copilot ─────────────────────────────────────────────────────
  startInterview: (candidateId: string) =>
    call<Pick<IInterview, "id" | "status">>(`${BASE}/interview?action=start`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ candidate_id: candidateId }) }),
  getInterview: (candidateId: string) =>
    call(`${BASE}/interview?candidate_id=${candidateId}`),
  getSuggestions: (interviewId: string, body: { current_section: string; transcript: string; latest_answer?: string }) =>
    call<{ suggestions: SuggestedQuestion[] }>(`${BASE}/interview?action=suggest&interview_id=${interviewId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  flagAnswer: (interviewId: string, body: { question: string; reason: string; timestamp: string; transcript_snapshot: string }) =>
    call(`${BASE}/interview?action=flag&interview_id=${interviewId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  completeInterview: (interviewId: string, body: { transcript: string }) =>
    call(`${BASE}/interview?action=complete&interview_id=${interviewId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  publishEvent: (interviewId: string, event_type: string, payload: unknown) =>
    call(`${BASE}/interview?action=event&interview_id=${interviewId}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event_type, payload }) }),
  getEvents: (interviewId: string) =>
    call<unknown[]>(`${BASE}/interview?interview_id=${interviewId}&list_events=true`),

  // ── Quick Launch ────────────────────────────────────────────────────────────
  quickLaunch: (body: { antifirm_interview_id: string; interview_title: string; candidate_name: string; candidate_email?: string; role_title?: string; job_description?: string }) =>
    call(`${BASE}/interview?action=quick-launch`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),

  // ── Meeting (LiveKit) ───────────────────────────────────────────────────────
  getLegacyInvite: (roomName: string) =>
    call<{ invite: string }>(`${BASE}/meeting`, { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room_name: roomName, participant_name: "Interviewer", is_moderator: true, issueInvite: true }) }),
  getMeetingToken: (roomName: string, participantName: string, isModerator = false) =>
    call<{ token: string; livekit_url: string }>(`${BASE}/meeting`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room_name: roomName, participant_name: participantName, is_moderator: isModerator, invite: isModerator ? undefined : new URLSearchParams(window.location.hash.slice(1)).get("invite") ?? undefined }) }),
};
