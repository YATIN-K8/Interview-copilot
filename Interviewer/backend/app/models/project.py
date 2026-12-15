import uuid
import enum
from datetime import datetime, timezone
from sqlalchemy import String, Text, Float, Integer, ForeignKey, DateTime, JSON, Enum as SAEnum
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db import Base


def utc_timestamp() -> datetime:
    """Use UTC while preserving the existing timestamp-without-time-zone columns."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class RoleCategory(str, enum.Enum):
    TECHNICAL = "technical"
    BUSINESS = "business"
    HYBRID = "hybrid"


class Project(Base):
    __tablename__ = "projects"

    owner_id: Mapped[str] = mapped_column(String(255), nullable=False, index=True)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    company: Mapped[str] = mapped_column(String(255), nullable=False)
    headcount: Mapped[int] = mapped_column(Integer, default=1)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_timestamp)

    roles: Mapped[list["Role"]] = relationship("Role", back_populates="project", cascade="all, delete-orphan")


class Role(Base):
    __tablename__ = "roles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    jd_raw: Mapped[str] = mapped_column(Text, nullable=True)

    # Extracted rubric from JD Analyzer (two-pass Gemini)
    rubric: Mapped[dict] = mapped_column(JSON, nullable=True)
    role_category: Mapped[RoleCategory] = mapped_column(SAEnum(RoleCategory), default=RoleCategory.TECHNICAL)

    # Fit score component weights (must sum to 100)
    weights: Mapped[dict] = mapped_column(JSON, default=dict)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_timestamp)

    project: Mapped["Project"] = relationship("Project", back_populates="roles")
    candidates: Mapped[list["Candidate"]] = relationship("Candidate", back_populates="role", cascade="all, delete-orphan")


class Candidate(Base):
    __tablename__ = "candidates"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    role_id: Mapped[str] = mapped_column(ForeignKey("roles.id"), nullable=False)

    name: Mapped[str] = mapped_column(String(255), nullable=False)
    email: Mapped[str] = mapped_column(String(255), nullable=True)
    source: Mapped[str] = mapped_column(String(100), nullable=True)  # "naukri" | "linkedin" | "manual"

    # GCS path to raw resume file
    resume_gcs_path: Mapped[str] = mapped_column(String(500), nullable=True)

    # Parsed structured claims from resume
    parsed_resume: Mapped[dict] = mapped_column(JSON, nullable=True)

    # Claim-to-evidence graph
    claim_graph: Mapped[dict] = mapped_column(JSON, nullable=True)

    # Fit Score (computed once at shortlisting)
    fit_score: Mapped[float] = mapped_column(Float, nullable=True)
    fit_score_breakdown: Mapped[dict] = mapped_column(JSON, nullable=True)

    # Verification flags
    verification_flags: Mapped[list] = mapped_column(JSON, nullable=True, default=list)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_timestamp)

    role: Mapped["Role"] = relationship("Role", back_populates="candidates")
    interviews: Mapped[list["Interview"]] = relationship("Interview", back_populates="candidate", cascade="all, delete-orphan")


class InterviewStatus(str, enum.Enum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"


class Interview(Base):
    __tablename__ = "interviews"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    candidate_id: Mapped[str] = mapped_column(ForeignKey("candidates.id"), nullable=False)

    status: Mapped[InterviewStatus] = mapped_column(SAEnum(InterviewStatus), default=InterviewStatus.SCHEDULED)
    transcript: Mapped[str] = mapped_column(Text, nullable=True)
    recording_gcs_path: Mapped[str] = mapped_column(String(500), nullable=True)

    # Interviewer flags [{question, reason, timestamp, transcript_snapshot}]
    interviewer_flags: Mapped[list] = mapped_column(JSON, nullable=True, default=list)

    # 5-segment scores from Scoring Engine
    segment_scores: Mapped[dict] = mapped_column(JSON, nullable=True)

    scheduled_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)
    completed_at: Mapped[datetime] = mapped_column(DateTime, nullable=True)

    candidate: Mapped["Candidate"] = relationship("Candidate", back_populates="interviews")
    events: Mapped[list["InterviewEvent"]] = relationship("InterviewEvent", back_populates="interview", cascade="all, delete-orphan")


class InterviewEventType(str, enum.Enum):
    TRANSCRIPT_SEGMENT = "transcript_segment"
    AI_SUGGESTION = "ai_suggestion"
    INTERVIEWER_FLAG = "interviewer_flag"
    SECTION_TRANSITION = "section_transition"
    RECORDING_STATUS = "recording_status"
    METADATA_UPDATE = "metadata_update"


class InterviewEvent(Base):
    __tablename__ = "interview_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    interview_id: Mapped[str] = mapped_column(ForeignKey("interviews.id"), nullable=False)
    event_type: Mapped[InterviewEventType] = mapped_column(SAEnum(InterviewEventType), nullable=False)
    payload: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utc_timestamp)

    interview: Mapped["Interview"] = relationship("Interview", back_populates="events")

