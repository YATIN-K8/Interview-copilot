import axios from 'axios'

const BASE = (import.meta as any).env.VITE_API_URL || 'http://localhost:8000'

export const api = axios.create({ baseURL: BASE })

api.interceptors.request.use(async config => {
  const destination = new URL(BASE, window.location.origin)
  if (new URL(config.url ?? '', destination).origin !== destination.origin ||
      (destination.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(destination.hostname))) {
    throw new Error('Invalid interview backend origin')
  }
  const invite = config.url === '/api/v1/meeting/token' && new URLSearchParams(location.hash.slice(1)).get('invite')
  if (invite) {
    config.headers.Authorization = 'Bearer ' + invite
  } else {
    const response = await fetch('/api/backend-token', { cache: 'no-store', redirect: 'error' })
    if (!response.ok) throw new Error('Sign in to Antifirm to continue')
    const { token } = await response.json()
    config.headers.Authorization = 'Bearer ' + token
  }
  return config
})

// ─── Types ────────────────────────────────────────────────────────────────────

export interface Project {
  id: string; name: string; company: string; headcount: number; created_at: string;
}

export type FitScoreWeights = Record<string, number>;

export interface JDRubric {
  must_haves: string[]; preferred: string[]; min_experience_years: number;
  domain: string; role_category: 'technical' | 'business' | 'hybrid';
  key_skills: string[]; primary_segments: string[]; extraction_confidence: number;
}

export interface Role {
  id: string; project_id: string; title: string; role_category: string;
  rubric: JDRubric | null; weights: FitScoreWeights;
}

export interface Candidate {
  id: string; name: string; email: string | null; source: string | null;
  fit_score: number | null; fit_score_breakdown: Record<string, number> | null;
  verification_flags: unknown[]; created_at: string;
  resume_uploaded?: boolean;
}

export interface FunnelStep { sourced: number; resume_parsed: number; shortlisted: number; interviewed: number; }

export interface RoleSummary {
  role_id: string; role_title: string; role_category: string;
  primary_segments: string[]; funnel: FunnelStep;
  top_candidates: { id: string; name: string; fit_score: number | null; source: string | null; has_flags: boolean }[];
}

export interface ProjectSummary {
  project_id: string; project_name: string; company: string; roles: RoleSummary[];
}

// ─── API Calls ────────────────────────────────────────────────────────────────

export const apiClient = {
  // Projects
  getProjects: () => api.get<Project[]>('/api/v1/jd/projects').then(r => r.data),
  createProject: (body: { name: string; company: string; headcount: number }) =>
    api.post<Project>('/api/v1/jd/projects', body).then(r => r.data),

  // Roles
  getRoles: (projectId: string) =>
    api.get<Role[]>(`/api/v1/jd/projects/${projectId}/roles`).then(r => r.data),
  createRole: (projectId: string, body: { title: string; jd_text: string; weights?: FitScoreWeights }) =>
    api.post<Role>(`/api/v1/jd/projects/${projectId}/roles`, { ...body, project_id: projectId }).then(r => r.data),

  // JD Analysis (ad-hoc)
  analyzeJD: (jd_text: string, role_title: string) =>
    api.post('/api/v1/jd/analyze', { jd_text, role_title }).then(r => r.data),
  parseJDFile: (file: File) => {
    const form = new FormData(); form.append('file', file)
    return api.post<{ text: string }>('/api/v1/jd/parse-file', form).then(r => r.data)
  },

  // Candidates
  getCandidates: (roleId: string) =>
    api.get<Candidate[]>(`/api/v1/resume/roles/${roleId}/candidates`).then(r => r.data),
  addCandidate: (body: { role_id: string; name: string; email?: string; source?: string }) =>
    api.post('/api/v1/resume/candidates', body).then(r => r.data),
  uploadResume: (candidateId: string, file: File) => {
    const form = new FormData(); form.append('file', file)
    return api.post(`/api/v1/resume/candidates/${candidateId}/upload`, form).then(r => r.data)
  },
  scoreCandidate: (candidateId: string) =>
    api.post(`/api/v1/resume/candidates/${candidateId}/score`).then(r => r.data),
  getCandidate: (candidateId: string) =>
    api.get(`/api/v1/resume/candidates/${candidateId}`).then(r => r.data),
  getCandidateReport: (candidateId: string) =>
    api.get(`/api/v1/resume/candidates/${candidateId}/report`).then(r => r.data),

  // Dashboard
  getProjectSummary: (projectId: string) =>
    api.get<ProjectSummary>(`/api/v1/dashboard/projects/${projectId}/summary`).then(r => r.data),
  getCandidateFull: (candidateId: string) =>
    api.get(`/api/v1/dashboard/candidates/${candidateId}/full`).then(r => r.data),

  // Verification (Module 3)
  verifyCandidate: (candidateId: string) =>
    api.post(`/api/v1/resume/candidates/${candidateId}/verify`).then(r => r.data),

  // Interview & Copilot (Module 4 & 5)
  startInterview: (candidateId: string) =>
    api.post('/api/v1/interview/start', { candidate_id: candidateId }).then(r => r.data),
  getInterview: (candidateId: string) =>
    api.get(`/api/v1/interview/candidates/${candidateId}`).then(r => r.data),
  getSuggestions: (interviewId: string, body: { current_section: string; transcript: string; latest_answer?: string }) =>
    api.post(`/api/v1/interview/${interviewId}/copilot/suggest`, body).then(r => r.data),
  flagAnswer: (interviewId: string, body: { question: string; reason: string; timestamp: string; transcript_snapshot: string }) =>
    api.post(`/api/v1/interview/${interviewId}/flag`, body).then(r => r.data),
  completeInterview: (interviewId: string, body: { transcript: string }) =>
    api.post(`/api/v1/interview/${interviewId}/complete`, body).then(r => r.data),
  uploadRecording: (interviewId: string, file: File) => {
    const form = new FormData(); form.append('file', file)
    return api.post(`/api/v1/interview/${interviewId}/upload-recording`, form).then(r => r.data)
  },
  publishEvent: (interviewId: string, event_type: string, payload: any) =>
    api.post(`/api/v1/interview/${interviewId}/events`, { event_type, payload }).then(r => r.data),
  getEvents: (interviewId: string) =>
    api.get<any[]>(`/api/v1/interview/${interviewId}/events`).then(r => r.data),

  async copyInvite(candidateId: string) {
    const { data } = await api.post<{ invite: string }>('/api/v1/meeting/invite/' + encodeURIComponent(candidateId))
    await navigator.clipboard.writeText(window.location.origin + '/join/' + encodeURIComponent(candidateId) + '#invite=' + data.invite)
  },

  // Meeting (LiveKit)
  getMeetingToken: (roomName: string, participantName: string, isModerator: boolean = false) =>
    api.post<{ token: string; livekit_url: string }>('/api/v1/meeting/token', {
      room_name: roomName,
      participant_name: participantName,
      is_moderator: isModerator,
    }).then(r => r.data),
}
