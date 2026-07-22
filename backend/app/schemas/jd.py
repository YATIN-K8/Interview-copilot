from typing import Optional
from pydantic import BaseModel, field_validator


# ─── JD Schemas ──────────────────────────────────────────────────────────────

class JDAnalyzeRequest(BaseModel):
    jd_text: str
    role_title: str

    @field_validator("jd_text")
    @classmethod
    def jd_not_empty(cls, v: str) -> str:
        if not v or len(v.strip()) < 50:
            raise ValueError("JD text must be at least 50 characters")
        return v.strip()


class JDRubric(BaseModel):
    must_haves: list[str]
    preferred: list[str]
    min_experience_years: int
    domain: str
    role_category: str  # technical | business | hybrid
    key_skills: list[str]
    primary_segments: list[str]  # which of the 5 interview segments are primary for this role
    extraction_confidence: float  # 0-1, how confident the LLM is in the extraction


class JDAnalyzeResponse(BaseModel):
    rubric: JDRubric
    warnings: list[str] = []  # items where validation found potential issues


# ─── Role Create/Response ─────────────────────────────────────────────────────

class RoleCreate(BaseModel):
    project_id: str
    title: str
    jd_text: str
    weights: Optional[dict[str, float]] = None

    @field_validator("weights")
    @classmethod
    def validate_weights(cls, v: Optional[dict[str, float]]) -> Optional[dict[str, float]]:
        if v is not None:
            total = sum(v.values())
            if abs(total - 100.0) > 0.01:
                raise ValueError("Fit score weights must sum to 100")
            if any(val < 0 for val in v.values()):
                raise ValueError("Weight must be non-negative")
        return v

class RoleResponse(BaseModel):
    id: str
    project_id: str
    title: str
    role_category: str
    rubric: Optional[dict] = None
    weights: dict[str, float]

    class Config:
        from_attributes = True
        from_attributes = True


# ─── Project Schemas ──────────────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    name: str
    company: str
    headcount: int = 1


class ProjectResponse(BaseModel):
    id: str
    name: str
    company: str
    headcount: int
    created_at: str

    class Config:
        from_attributes = True
