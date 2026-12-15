"""
Resume Router — /api/v1/resume

Endpoints:
  POST /candidates             — Add a candidate to a role
  POST /candidates/{id}/upload — Upload resume PDF/DOCX; triggers parsing
  POST /candidates/{id}/score  — Compute evidence-based Fit Score
  GET  /roles/{role_id}/candidates — List candidates for a role (for dashboard)
  GET  /candidates/{id}        — Get full candidate detail
"""

import asyncio
import logging
import os
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db import get_db
from app.models import Candidate, Role
from app.schemas.resume import CandidateCreate, CandidateListItem, FitScoreResponse
from app.services.resume_parser import parse_resume
from app.services.resume_scorer import compute_fit_score
from app.services.profile_verifier import verify_profile
from app.config import get_settings
from app.services.gcs import upload_file_to_gcs, download_file_from_gcs

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/resume", tags=["Resume Intelligence"])

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".doc"}
MAX_FILE_SIZE_MB = 10


# ─── Candidates ───────────────────────────────────────────────────────────────

@router.post("/candidates", status_code=201)
async def add_candidate(body: CandidateCreate, db: AsyncSession = Depends(get_db)):
    """Register a candidate for a role (before uploading their resume)."""
    role = await db.get(Role, body.role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")

    candidate = Candidate(
        role_id=body.role_id,
        name=body.name,
        email=body.email,
        source=body.source or "manual",
    )
    db.add(candidate)
    await db.commit()
    await db.refresh(candidate)
    return {"id": candidate.id, "name": candidate.name, "role_id": candidate.role_id}


@router.post("/candidates/{candidate_id}/upload")
async def upload_resume(
    candidate_id: str,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """
    Upload a PDF or DOCX resume.
    Immediately parses it into structured claims via Gemini.
    Stores parsed result in the DB (no Fit Score yet — that's a separate step).
    """
    candidate = await db.get(Candidate, candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    # Validate file type
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported file type '{ext}'. Upload PDF or DOCX."
        )

    content = await file.read(MAX_FILE_SIZE_MB * 1024 * 1024 + 1)
    if len(content) > MAX_FILE_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File too large. Max {MAX_FILE_SIZE_MB}MB.")

    # Parse resume
    try:
        parsed = await parse_resume(content, file.filename)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    except Exception as e:
        logger.error("Resume parse failed for candidate %s: %s", candidate_id, e)
        raise HTTPException(status_code=500, detail="Resume parsing failed") from e

    # Save resume (try GCS first, fallback to local)
    settings = get_settings()
    blob_name = f"resumes/{candidate_id}{ext}"
    gcs_path = await asyncio.to_thread(upload_file_to_gcs, settings.gcs_bucket_name, blob_name, content)
    
    if gcs_path:
        candidate.resume_gcs_path = gcs_path
    else:
        # Local fallback
        upload_dir = Path("uploads/resumes")
        await asyncio.to_thread(upload_dir.mkdir, parents=True, exist_ok=True)
        local_path = upload_dir / f"{candidate_id}{ext}"
        await asyncio.to_thread(local_path.write_bytes, content)
        candidate.resume_gcs_path = str(local_path)

    # Persist parsed resume (claim graph initialized, no fit score yet)
    candidate.parsed_resume = parsed.model_dump()
    candidate.claim_graph = {
        claim.claim_id: {
            "text": claim.text,
            "category": claim.category,
            "evidence_sources": {
                "resume": claim.evidence_present,
                "external_profile": None,  # filled in Phase 2
                "interview": None,          # filled in Phase 3
            },
            "confidence": claim.confidence,
        }
        for claim in parsed.claims
    }
    await db.commit()

    return {
        "candidate_id": candidate_id,
        "parsed_name": parsed.candidate_name,
        "total_claims": len(parsed.claims),
        "claims_with_evidence": sum(1 for c in parsed.claims if c.evidence_present),
        "claims_without_evidence": sum(1 for c in parsed.claims if not c.evidence_present),
        "message": "Resume parsed successfully. Run /score to compute Fit Score.",
    }


@router.post("/candidates/{candidate_id}/score", response_model=FitScoreResponse)
async def score_candidate(candidate_id: str, db: AsyncSession = Depends(get_db)):
    """
    Compute the evidence-based Fit Score for a candidate.
    Requires resume to be uploaded and parsed first.
    This score is immutable after computation — it is the shortlisting score.
    """
    candidate = await db.get(Candidate, candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if not candidate.parsed_resume:
        raise HTTPException(
            status_code=422,
            detail="No parsed resume found. Upload a resume first."
        )

    role = await db.get(Role, candidate.role_id)
    if not role or not role.rubric:
        raise HTTPException(status_code=422, detail="Role rubric not found. Analyze JD first.")

    weights = role.weights

    try:
        result = await compute_fit_score(
            candidate_id=candidate_id,
            role_id=role.id,
            parsed_resume=candidate.parsed_resume,
            rubric=role.rubric,
            weights=weights,
        )
    except Exception as e:
        logger.error("Fit scoring failed for candidate %s: %s", candidate_id, e)
        raise HTTPException(status_code=500, detail="Scoring failed") from e

    # Persist (score is now locked — not recalculated post-interview)
    candidate.fit_score = result.fit_score
    candidate.fit_score_breakdown = result.breakdown.model_dump()
    await db.commit()

    return result


@router.post("/candidates/{candidate_id}/verify")
async def verify_candidate(candidate_id: str, db: AsyncSession = Depends(get_db)):
    """
    Simulate checking candidate claims against external profile listings.
    Generates verification flags and updates the Candidate object.
    """
    candidate = await db.get(Candidate, candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    if not candidate.parsed_resume:
        raise HTTPException(
            status_code=422,
            detail="No parsed resume found. Upload a resume first."
        )

    try:
        flags = await verify_profile(candidate.parsed_resume)
        
        # Save verification flags
        current_flags = list(candidate.verification_flags or [])
        # Avoid duplicate mock external flags
        existing_sources = {f.get("source") for f in current_flags}
        for f in flags:
            if f.get("source") not in existing_sources:
                current_flags.append({
                    "source": f.get("source", "External Profile"),
                    "reason": f.get("reason", "Inconsistency"),
                    "details": f.get("details", "")
                })
        candidate.verification_flags = current_flags
        
        # Update claim graph external_profile evidence flag
        claim_graph = dict(candidate.claim_graph or {})
        for cid, claim in claim_graph.items():
            # If there's an inconsistency flag related to this claim's category/skills, mark false, else true
            category = claim.get("category", "")
            # Check if any flags mention this category
            has_discrepancy = any(
                category.lower() in f.get("reason", "").lower() or category.lower() in f.get("details", "").lower()
                for f in flags
            )
            claim_graph[cid]["evidence_sources"]["external_profile"] = not has_discrepancy
            
        candidate.claim_graph = claim_graph
        await db.commit()
    except Exception as e:
        logger.error("Verification failed for candidate %s: %s", candidate_id, e)
        raise HTTPException(status_code=500, detail="Verification failed") from e

    return {"candidate_id": candidate_id, "verification_flags": candidate.verification_flags}


# ─── Listings ─────────────────────────────────────────────────────────────────

@router.get("/roles/{role_id}/candidates", response_model=list[CandidateListItem])
async def list_candidates(role_id: str, db: AsyncSession = Depends(get_db)):
    """List all candidates for a role, ordered by Fit Score descending (for shortlisting dashboard)."""
    result = await db.execute(
        select(Candidate)
        .where(Candidate.role_id == role_id)
        .order_by(Candidate.fit_score.desc().nullslast())
    )
    candidates = result.scalars().all()
    return [
        CandidateListItem(
            id=c.id,
            name=c.name,
            email=c.email,
            source=c.source,
            fit_score=c.fit_score,
            fit_score_breakdown=c.fit_score_breakdown,
            verification_flags=c.verification_flags or [],
            created_at=c.created_at.isoformat(),
            resume_uploaded=c.resume_gcs_path is not None or c.parsed_resume is not None,
        )
        for c in candidates
    ]


@router.get("/candidates/{candidate_id}")
async def get_candidate(candidate_id: str, db: AsyncSession = Depends(get_db)):
    """Full candidate detail — parsed resume, claim graph, fit score, flags."""
    candidate = await db.get(Candidate, candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")
    return {
        "id": candidate.id,
        "name": candidate.name,
        "email": candidate.email,
        "source": candidate.source,
        "fit_score": candidate.fit_score,
        "fit_score_breakdown": candidate.fit_score_breakdown,
        "parsed_resume": candidate.parsed_resume,
        "claim_graph": candidate.claim_graph,
        "verification_flags": candidate.verification_flags or [],
        "created_at": candidate.created_at.isoformat(),
        "resume_gcs_path": candidate.resume_gcs_path,
    }


@router.get("/candidates/{candidate_id}/resume")
async def download_candidate_resume(candidate_id: str, db: AsyncSession = Depends(get_db)):
    """Retrieve and stream the candidate's resume (PDF/DOCX)."""
    candidate = await db.get(Candidate, candidate_id)
    if not candidate or not candidate.resume_gcs_path:
        raise HTTPException(status_code=404, detail="Resume not found")

    path_str = candidate.resume_gcs_path
    
    # Determine content/media type
    ext = os.path.splitext(path_str)[1].lower()
    media_type = "application/octet-stream"
    if ext == ".pdf":
        media_type = "application/pdf"
    elif ext in (".docx", ".doc"):
        media_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    if path_str.startswith("gs://"):
        file_bytes = await asyncio.to_thread(download_file_from_gcs, path_str)
        if not file_bytes:
            raise HTTPException(status_code=404, detail="Failed to retrieve resume from storage")
        return Response(file_bytes, media_type=media_type)
    else:
        filepath = Path(path_str)
        if not await asyncio.to_thread(filepath.exists):
            raise HTTPException(status_code=404, detail="Resume file not found")
        return FileResponse(filepath, media_type=media_type)


@router.get("/candidates/{candidate_id}/report")
async def get_candidate_report(candidate_id: str, db: AsyncSession = Depends(get_db)):
    """Generate and return a structured summary evaluation report for a candidate."""
    from app.services.report_generator import ReportService
    report = await ReportService.generate_candidate_report(candidate_id, db)
    if "error" in report:
        raise HTTPException(status_code=404, detail=report["error"])
    return report

