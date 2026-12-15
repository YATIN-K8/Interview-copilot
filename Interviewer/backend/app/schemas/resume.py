from typing import Optional
from pydantic import BaseModel


# ─── Resume Claim Schemas ─────────────────────────────────────────────────────

class ResumeClaim(BaseModel):
    """A single verifiable claim extracted from a resume."""
    claim_id: str
    text: str                    # e.g. "Built YOLOv8 real-time detection system"
    category: str                # skill | project | experience | education | certification
    skill_tags: list[str]        # e.g. ["PyTorch", "YOLOv8", "Computer Vision"]
    evidence_present: bool       # does the resume itself support this claim with specifics?
    evidence_details: str        # what supporting detail exists (or "none")
    confidence: float            # 0-1 — LLM confidence in extraction


class ParsedResume(BaseModel):
    candidate_name: str
    email: Optional[str] = None
    total_experience_years: float
    education: list[dict]        # [{degree, institution, year}]
    skills: list[str]
    claims: list[ResumeClaim]
    raw_sections: dict           # {section_name: raw_text} for audit trail


# ─── Fit Score Schemas ────────────────────────────────────────────────────────

class FitScoreDetail(BaseModel):
    """Per-sub-score reasoning — what the LLM used to arrive at the score."""
    sub_score_name: str
    raw_score: float             # 0-100
    weighted_contribution: float # raw_score * weight / 100
    reasoning: str
    evidence_cited: list[str]    # specific claims/text that drove this score


class FitScoreResponse(BaseModel):
    candidate_id: str
    role_id: str
    fit_score: float             # 0-100, weighted composite
    breakdown: dict[str, float]
    details: list[FitScoreDetail]
    unverified_claims: list[str] # claims that have no supporting evidence
    computed_at: str


# ─── Candidate Schemas ────────────────────────────────────────────────────────

class CandidateCreate(BaseModel):
    role_id: str
    name: str
    email: Optional[str] = None
    source: Optional[str] = "manual"  # naukri | linkedin | manual


class CandidateListItem(BaseModel):
    id: str
    name: str
    email: Optional[str] = None
    source: Optional[str] = None
    fit_score: Optional[float] = None
    fit_score_breakdown: Optional[dict] = None
    verification_flags: list
    created_at: str
    resume_uploaded: bool = False

    class Config:
        from_attributes = True
