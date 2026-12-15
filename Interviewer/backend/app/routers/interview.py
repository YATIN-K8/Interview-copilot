"""
Interview Router — /api/v1/interview
"""

import logging
from pathlib import Path
from app.models.project import utc_timestamp
import asyncio
import shutil
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File as FastAPIFile, Response
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db import get_db
from app.models.project import Interview, Candidate, Role, InterviewStatus, InterviewEvent, InterviewEventType
from app.schemas.interview import (
    InterviewCreate,
    InterviewStartResponse,
    InterviewerFlagRequest,
    QuestionSuggestionRequest,
    InterviewCompleteRequest,
    CopilotSuggestionsResponse,
    InterviewScoresResponse,
    InterviewEventCreate,
    InterviewEventResponse
)
from app.services.interview_copilot import generate_copilot_questions
from app.services.scoring_engine import evaluate_interview
from app.config import get_settings
from app.services.gcs import upload_file_to_gcs, download_file_from_gcs

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/interview", tags=["Interview Intelligence"])


@router.post("/start", response_model=InterviewStartResponse)
async def start_interview(body: InterviewCreate, db: AsyncSession = Depends(get_db)):
    """Initialize or retrieve a scheduled interview for a candidate, setting status to IN_PROGRESS."""
    candidate = await db.get(Candidate, body.candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    # Check if there is already an interview
    result = await db.execute(
        select(Interview).where(Interview.candidate_id == body.candidate_id)
    )
    interview = result.scalars().first()

    if not interview:
        interview = Interview(
            candidate_id=body.candidate_id,
            status=InterviewStatus.IN_PROGRESS,
            scheduled_at=utc_timestamp(),
            interviewer_flags=[],
            transcript=""
        )
        db.add(interview)
    else:
        # Re-open or update to IN_PROGRESS
        interview.status = InterviewStatus.IN_PROGRESS
        if not interview.scheduled_at:
            interview.scheduled_at = utc_timestamp()
            
    await db.commit()
    await db.refresh(interview)
    
    return InterviewStartResponse(
        id=interview.id,
        candidate_id=interview.candidate_id,
        status=interview.status.value,
        scheduled_at=interview.scheduled_at.isoformat() if interview.scheduled_at else None
    )


@router.get("/candidates/{candidate_id}")
async def get_candidate_interview(candidate_id: str, db: AsyncSession = Depends(get_db)):
    """Retrieve the interview details for a specific candidate."""
    result = await db.execute(
        select(Interview).where(Interview.candidate_id == candidate_id)
    )
    interview = result.scalars().first()
    if not interview:
        raise HTTPException(status_code=404, detail="No interview found for this candidate")
        
    return {
        "id": interview.id,
        "candidate_id": interview.candidate_id,
        "status": interview.status.value,
        "transcript": interview.transcript,
        "interviewer_flags": interview.interviewer_flags or [],
        "segment_scores": interview.segment_scores,
        "scheduled_at": interview.scheduled_at.isoformat() if interview.scheduled_at else None,
        "completed_at": interview.completed_at.isoformat() if interview.completed_at else None
    }


@router.post("/{interview_id}/copilot/suggest", response_model=CopilotSuggestionsResponse)
async def suggest_questions(
    interview_id: str,
    body: QuestionSuggestionRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Get 3 ranked follow-up questions privately for the interviewer, 
    based on the current stage and transcript context.
    """
    interview = await db.get(Interview, interview_id)
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")

    candidate = await db.get(Candidate, interview.candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    role = await db.get(Role, candidate.role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")

    # Call copilot service
    suggestions = await generate_copilot_questions(
        current_section=body.current_section,
        role_category=role.role_category.value,
        rubric=role.rubric or {},
        parsed_resume=candidate.parsed_resume or {},
        transcript=body.transcript
    )

    return CopilotSuggestionsResponse(suggestions=suggestions)


@router.post("/{interview_id}/flag")
async def flag_answer(
    interview_id: str,
    body: InterviewerFlagRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    Recruiter registers a live observation flag during the interview.
    Captured with timestamp and transcript snapshot.
    """
    interview = await db.get(Interview, interview_id)
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")

    flags = list(interview.interviewer_flags or [])
    new_flag = {
        "question": body.question,
        "reason": body.reason,
        "timestamp": body.timestamp,
        "transcript_snapshot": body.transcript_snapshot
    }
    flags.append(new_flag)
    
    interview.interviewer_flags = flags
    await db.commit()
    
    # Also link this to candidate verification flags to consolidate them on the dashboard
    candidate = await db.get(Candidate, interview.candidate_id)
    if candidate:
        cand_flags = list(candidate.verification_flags or [])
        cand_flags.append({
            "source": "interview_flag",
            "reason": body.reason,
            "details": f"Flagged answer at {body.timestamp}: '{body.transcript_snapshot}'"
        })
        candidate.verification_flags = cand_flags
        await db.commit()

    return {"status": "flagged", "total_flags": len(flags)}


@router.post("/{interview_id}/complete", response_model=InterviewScoresResponse)
async def complete_interview(
    interview_id: str,
    body: InterviewCompleteRequest,
    db: AsyncSession = Depends(get_db)
):
    """
    End the interview session.
    Triggers the Scoring Engine to compute 5 segment scores and updates the Candidate's Claim Graph.
    """
    interview = await db.get(Interview, interview_id)
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")

    candidate = await db.get(Candidate, interview.candidate_id)
    if not candidate:
        raise HTTPException(status_code=404, detail="Candidate not found")

    role = await db.get(Role, candidate.role_id)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")

    # Update transcript
    interview.transcript = body.transcript
    interview.status = InterviewStatus.COMPLETED
    interview.completed_at = utc_timestamp()

    # Evaluate transcript via scoring engine
    try:
        eval_result = await evaluate_interview(
            rubric=role.rubric or {},
            parsed_resume=candidate.parsed_resume or {},
            interviewer_flags=interview.interviewer_flags or [],
            transcript=body.transcript
        )
    except Exception as e:
        logger.error("Interview scoring failed: %s", e)
        raise HTTPException(status_code=500, detail="Interview evaluation failed") from e

    # Process and save segment scores
    segment_scores = {}
    for seg_key in [
        "technical_domain_knowledge",
        "project_depth_ownership",
        "problem_solving",
        "claim_validation",
        "communication"
    ]:
        seg_detail = eval_result[seg_key]
        segment_scores[seg_key] = {
            "score": seg_detail.score,
            "reasoning": seg_detail.reasoning,
            "evidence": seg_detail.evidence
        }
        
    interview.segment_scores = segment_scores

    # Update candidate's claim graph confidence and evidence flags based on evaluation updates
    claim_updates = eval_result.get("claim_updates", [])
    claim_graph = dict(candidate.claim_graph or {})
    
    for update in claim_updates:
        cid = update.get("claim_id")
        if cid and cid in claim_graph:
            validated = update.get("interview_validated")
            adj = update.get("confidence_adjustment", 0.0)
            
            # Update interview source flag
            claim_graph[cid]["evidence_sources"]["interview"] = validated
            
            # Adjust confidence score
            conf = claim_graph[cid].get("confidence", 1.0)
            claim_graph[cid]["confidence"] = max(0.0, min(1.0, conf + adj))
            
    candidate.claim_graph = claim_graph
    
    await db.commit()
    await db.refresh(interview)

    # Convert mapping to response schema format
    resp_scores = {}
    for k, v in segment_scores.items():
        resp_scores[k] = {
            "score": v["score"],
            "reasoning": v["reasoning"],
            "evidence": v["evidence"]
        }

    return InterviewScoresResponse(
        id=interview.id,
        candidate_id=interview.candidate_id,
        status=interview.status.value,
        segment_scores=resp_scores,
        interviewer_flags=interview.interviewer_flags or [],
        completed_at=interview.completed_at.isoformat()
    )


@router.post("/{interview_id}/upload-recording")
async def upload_recording(
    interview_id: str,
    file: UploadFile = FastAPIFile(...),
    db: AsyncSession = Depends(get_db)
):
    """Upload the interview video recording (WebM)."""
    interview = await db.get(Interview, interview_id)
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")

    # UploadFile is already spooled to disk. Stream it without a full in-memory copy.
    size = file.size
    # Try GCS upload first, fallback to local file
    settings = get_settings()
    blob_name = f"recordings/{interview_id}.webm"
    gcs_path = await asyncio.to_thread(upload_file_to_gcs, settings.gcs_bucket_name, blob_name, file.file)
    
    if gcs_path:
        interview.recording_gcs_path = gcs_path
    else:
        # Save locally (fallback)
        upload_dir = Path("uploads/recordings")
        await asyncio.to_thread(upload_dir.mkdir, parents=True, exist_ok=True)
        filepath = upload_dir / f"{interview_id}.webm"
        await file.seek(0)

        def stream_recording():
            with filepath.open("wb") as target:
                shutil.copyfileobj(file.file, target, length=1024 * 1024)

        await asyncio.to_thread(stream_recording)
        interview.recording_gcs_path = str(filepath)
        
    await db.commit()
    return {"status": "uploaded", "path": interview.recording_gcs_path, "size_bytes": size}


@router.get("/{interview_id}/recording")
async def get_recording(interview_id: str, db: AsyncSession = Depends(get_db)):
    """Retrieve and stream the interview video recording (WebM)."""
    interview = await db.get(Interview, interview_id)
    if not interview or not interview.recording_gcs_path:
        raise HTTPException(status_code=404, detail="Recording not found")

    path_str = interview.recording_gcs_path
    if path_str.startswith("gs://"):
        file_bytes = await asyncio.to_thread(download_file_from_gcs, path_str)
        if not file_bytes:
            raise HTTPException(status_code=404, detail="Failed to retrieve recording from storage")
        return Response(file_bytes, media_type="video/webm")
    else:
        filepath = Path(path_str)
        if not await asyncio.to_thread(filepath.exists):
            raise HTTPException(status_code=404, detail="Recording file not found")
        return FileResponse(filepath, media_type="video/webm")


@router.post("/{interview_id}/events", response_model=InterviewEventResponse)
async def create_interview_event(
    interview_id: str,
    body: InterviewEventCreate,
    db: AsyncSession = Depends(get_db)
):
    """
    Publish a new event to the interview event stream.
    Automatically drives derived state updates in the parent interview or candidate.
    """
    interview = await db.get(Interview, interview_id)
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")

    event = InterviewEvent(
        interview_id=interview_id,
        event_type=body.event_type,
        payload=body.payload
    )
    db.add(event)

    # State mutations based on event type
    if body.event_type == InterviewEventType.TRANSCRIPT_SEGMENT:
        # Append to interview transcript
        speaker = body.payload.get("speaker", "unknown")
        text = body.payload.get("text", "")
        if text:
            line = f"{speaker.capitalize()}: {text}\n"
            interview.transcript = (interview.transcript or "") + line
            
    elif body.event_type == InterviewEventType.INTERVIEWER_FLAG:
        # Append to interviewer flags list
        flags = list(interview.interviewer_flags or [])
        new_flag = {
            "question": body.payload.get("question", "General"),
            "reason": body.payload.get("reason", "other"),
            "timestamp": body.payload.get("timestamp", utc_timestamp().isoformat()),
            "transcript_snapshot": body.payload.get("transcript_snapshot", "")
        }
        flags.append(new_flag)
        interview.interviewer_flags = flags
        
        # Consolidate candidate verification flags
        candidate = await db.get(Candidate, interview.candidate_id)
        if candidate:
            cand_flags = list(candidate.verification_flags or [])
            cand_flags.append({
                "source": "interview_flag",
                "reason": body.payload.get("reason", "other"),
                "details": f"Flagged answer: '{body.payload.get('transcript_snapshot', '')}'"
            })
            candidate.verification_flags = cand_flags

    await db.commit()
    await db.refresh(event)
    return event


@router.get("/{interview_id}/events", response_model=list[InterviewEventResponse])
async def list_interview_events(
    interview_id: str,
    db: AsyncSession = Depends(get_db)
):
    """
    Retrieve the full timeline of events for an interview.
    """
    result = await db.execute(
        select(InterviewEvent)
        .where(InterviewEvent.interview_id == interview_id)
        .order_by(InterviewEvent.created_at.asc())
    )
    return result.scalars().all()


