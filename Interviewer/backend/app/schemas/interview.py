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

