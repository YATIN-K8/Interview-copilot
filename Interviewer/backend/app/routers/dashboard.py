"""
Dashboard Router — /api/v1/dashboard

Aggregated views for the recruiter dashboard.
"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import selectinload

from app.db import get_db
from app.models import Project, Role, Candidate, Interview, InterviewStatus

router = APIRouter(prefix="/api/v1/dashboard", tags=["Dashboard"])


@router.get("/projects/{project_id}/summary")
async def project_summary(project_id: str, db: AsyncSession = Depends(get_db)):
    """Hiring funnel counts + top candidates per role for the main dashboard."""
    project = await db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    roles_result = await db.execute(select(Role).where(Role.project_id == project_id))
    roles = roles_result.scalars().all()

    role_summaries = []
    for role in roles:
        cands_result = await db.execute(
            select(Candidate)
            .options(selectinload(Candidate.interviews))
            .where(Candidate.role_id == role.id)
            .order_by(Candidate.fit_score.desc().nullslast())
        )
        candidates = cands_result.scalars().all()

        # Funnel counts
        total = len(candidates)
        screened = sum(1 for c in candidates if c.parsed_resume is not None)
        shortlisted = sum(1 for c in candidates if c.fit_score is not None and c.fit_score >= 60)
        interviewed = sum(1 for c in candidates if c.interviews)

        role_summaries.append({
            "role_id": role.id,
            "role_title": role.title,
            "role_category": role.role_category,
            "primary_segments": role.rubric.get("primary_segments", []) if role.rubric else [],
            "funnel": {
                "sourced": total,
                "resume_parsed": screened,
                "shortlisted": shortlisted,
                "interviewed": interviewed,
            },
            "top_candidates": [
                {
                    "id": c.id,
                    "name": c.name,
                    "fit_score": c.fit_score,
                    "source": c.source,
                    "has_flags": bool(c.verification_flags),
                }
                for c in candidates[:5]  # top 5
            ],
        })

    return {
        "project_id": project.id,
        "project_name": project.name,
        "company": project.company,
        "roles": role_summaries,
    }


@router.get("/candidates/{candidate_id}/full")
async def candidate_full_view(candidate_id: str, db: AsyncSession = Depends(get_db)):
    """Full candidate profile for the detail view — all evidence, scores, and flags."""
    candidate = await db.get(Candidate, candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    role = await db.get(Role, candidate.role_id)

    interviews_result = await db.execute(
        select(Interview).where(Interview.candidate_id == candidate_id)
    )
    interviews = interviews_result.scalars().all()

    return {
        "candidate": {
            "id": candidate.id,
            "name": candidate.name,
            "email": candidate.email,
            "source": candidate.source,
            "created_at": candidate.created_at.isoformat(),
            "resume_gcs_path": candidate.resume_gcs_path,
        },
        "role": {
            "id": role.id if role else None,
            "title": role.title if role else None,
            "category": role.role_category if role else None,
            "primary_segments": role.rubric.get("primary_segments", []) if role and role.rubric else [],
        },
        "fit_score": candidate.fit_score,
        "fit_score_breakdown": candidate.fit_score_breakdown,
        "claim_graph": candidate.claim_graph,
        "verification_flags": candidate.verification_flags or [],
        "interviews": [
            {
                "id": i.id,
                "status": i.status.value,
                "segment_scores": i.segment_scores,
                "transcript": i.transcript,
                "interviewer_flags": i.interviewer_flags or [],
                "completed_at": i.completed_at.isoformat() if i.completed_at else None,
                "has_recording": bool(i.recording_gcs_path),
            }
            for i in interviews
        ],
    }
