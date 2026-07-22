from typing import Optional, List, Dict
from pydantic import BaseModel

class InterviewCreate(BaseModel):
    candidate_id: str

class InterviewStartResponse(BaseModel):
    id: str
    candidate_id: str
    status: str
    scheduled_at: Optional[str] = None

class InterviewerFlagRequest(BaseModel):
    question: str
    reason: str                     # "suspected_assistance" | "contradicts_resume" | "inconsistent_seniority" | "other"
    timestamp: str
    transcript_snapshot: str

class QuestionSuggestionRequest(BaseModel):
    current_section: str            # "common_core" | "resume_validation" | "adaptive_depth" | "scenario_problem"
    transcript: str                 # Full running transcript or last few turns
    latest_answer: Optional[str] = None

class SuggestedQuestion(BaseModel):
    question: str
    reason: str
    skill_tested: str
    priority: int                   # 1 (high) to 3 (low)
    question_type: str              # "Clarification" | "Technical Depth" | "Evidence" | "Scenario" | "Contradiction" | "Project Ownership" | "Failure Analysis"

class CopilotSuggestionsResponse(BaseModel):
    suggestions: List[SuggestedQuestion]

class InterviewCompleteRequest(BaseModel):
    transcript: str

class SegmentScoreDetail(BaseModel):
    score: float
    reasoning: str
    evidence: List[str]

class InterviewScoresResponse(BaseModel):
    id: str
    candidate_id: str
    status: str
    segment_scores: Dict[str, SegmentScoreDetail]
    interviewer_flags: List[dict]
    completed_at: str


# ─── Event-Driven Schemas ─────────────────────────────────────
from datetime import datetime
from app.models.project import InterviewEventType

class InterviewEventCreate(BaseModel):
    event_type: InterviewEventType
    payload: dict

class InterviewEventResponse(BaseModel):
    id: str
    interview_id: str
    event_type: InterviewEventType
    payload: dict
    created_at: datetime


    class Config:
        from_attributes = True


# ─── Aural.ai Quick-Launch Bridge ────────────────────────────────────────────
class QuickLaunchRequest(BaseModel):
    """
    Called by Aural.ai when the interviewer picks 'Human Interview' mode.
    Creates a minimal Project → Role → Candidate chain in Antifirm's DB
    and returns the candidateId so the frontend can route directly to
    /interview/:candidateId.
    """
    aural_interview_id: str           # Aural.ai interview ID (for traceability)
    interview_title: str              # e.g. "Senior React Developer Interview"
    candidate_name: str = "Candidate"
    candidate_email: Optional[str] = None
    job_description: Optional[str] = None   # Passed through for copilot context
    role_title: Optional[str] = None


class QuickLaunchResponse(BaseModel):
    candidate_id: str
    interview_id: str                 # Antifirm interview ID
    project_id: str
    role_id: str
    interviewer_url: str              # /interview/:candidateId  (frontend route)
    candidate_join_url: str           # /join/:candidateId       (share with candidate)
