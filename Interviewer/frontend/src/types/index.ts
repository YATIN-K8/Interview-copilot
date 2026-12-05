/**
 * Shared TypeScript types for the AI Interview Copilot Platform.
 * Single source of truth — all components import from here.
 */

// ─── Transcript ─────────────────────────────────────────────
export interface TranscriptEntry {
  speaker: 'interviewer' | 'candidate' | 'system'
  text: string
  time: string
  questionNum?: number
}

// ─── Copilot ────────────────────────────────────────────────
export interface SuggestedQuestion {
  question: string
  reason: string
  skill_tested: string
  priority: number
  question_type: string
}

// ─── Interview ──────────────────────────────────────────────
export interface InterviewData {
  id: string
  candidate_id: string
  status: string
  scheduled_at?: string | null
  transcript?: string
  interviewer_flags?: InterviewFlag[]
  segment_scores?: Record<string, SegmentScore>
  completed_at?: string | null
}

export interface InterviewFlag {
  question: string
  reason: string
  timestamp: string
  transcript_snapshot: string
}

export interface SegmentScore {
  score: number
  reasoning: string
  evidence: string[]
}

// ─── Candidate ──────────────────────────────────────────────
export interface CandidateProfile {
  id: string
  name: string
  email?: string | null
  source?: string | null
  created_at: string
  resume_gcs_path?: string | null
}

export interface CandidateFullData {
  candidate: CandidateProfile
  role?: {
    id: string
    title: string
    category: string
    primary_segments: string[]
  }
  fit_score: number | null
  fit_score_breakdown: Record<string, number> | null
  claim_graph: Record<string, ClaimEntry> | null
  verification_flags: unknown[]
  interviews: InterviewData[]
}

export interface ClaimEntry {
  text: string
  category: string
  evidence_sources: {
    resume: boolean | null
    external_profile: boolean | null
    interview: boolean | null
  }
  confidence: number
}

// ─── Interview Sections ─────────────────────────────────────
export const INTERVIEW_SECTIONS = [
  { id: 'common_core', label: 'Core' },
  { id: 'resume_validation', label: 'Resume' },
  { id: 'adaptive_depth', label: 'Depth' },
  { id: 'scenario_problem', label: 'Scenario' },
] as const

export type InterviewSectionId = typeof INTERVIEW_SECTIONS[number]['id']

// ─── Segment Labels ─────────────────────────────────────────
export const SEGMENT_KEYS = [
  'technical_domain_knowledge',
  'project_depth_ownership',
  'problem_solving',
  'claim_validation',
  'communication',
] as const

export const SEGMENT_LABELS: Record<string, string> = {
  technical_domain_knowledge: 'Technical / Domain Knowledge',
  project_depth_ownership: 'Project Depth & Ownership',
  problem_solving: 'Problem Solving',
  claim_validation: 'Claim Validation',
  communication: 'Communication',
}

// ─── Meeting Abstraction ────────────────────────────────────
export interface MeetingParticipant {
  id: string
  name: string
  isLocal: boolean
  audioActive: boolean
  videoActive: boolean
  stream: MediaStream | null
}

export interface MeetingState {
  isConnected: boolean
  isMuted: boolean
  isCameraOn: boolean
  error: string | null
  participants: MeetingParticipant[]
}

export interface MeetingAdapter {
  state: MeetingState
  joinRoom: (roomId: string, participantName: string, role: 'interviewer' | 'candidate') => Promise<void>
  leaveRoom: () => Promise<void>
  toggleMic: () => void
  toggleCamera: () => void
  localVideoRef: React.RefObject<HTMLVideoElement | null>
  livekitToken: string | null
  livekitUrl: string | null
}

