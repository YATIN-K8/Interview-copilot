import logging
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.models import Candidate, Role, Interview, InterviewEvent, Project

logger = logging.getLogger(__name__)

class ReportService:
    @staticmethod
    async def generate_candidate_report(candidate_id: str, db: AsyncSession) -> dict:
        """
        Compile candidate performance, claim verification, interview events,
        flags, and next-step recommendations into a structured evaluation report.
        """
        # Fetch candidate with relationships
        candidate = await db.get(Candidate, candidate_id)
        if not candidate:
            return {"error": "Candidate not found"}

        role = await db.get(Role, candidate.role_id)
        project = await db.get(Project, role.project_id) if role else None

        # Fetch interviews
        result = await db.execute(
            select(Interview).where(Interview.candidate_id == candidate_id)
        )
        interviews = result.scalars().all()
        interview = interviews[0] if interviews else None

        # Fetch events if interview exists
        events = []
        if interview:
            ev_result = await db.execute(
                select(InterviewEvent)
                .where(InterviewEvent.interview_id == interview.id)
                .order_by(InterviewEvent.created_at.asc())
            )
            events = ev_result.scalars().all()

        # Parse claim graph
        claims_summary = []
        if candidate.claim_graph:
            for cid, claim in candidate.claim_graph.items():
                claims_summary.append({
                    "id": cid,
                    "text": claim.get("text", ""),
                    "category": claim.get("category", ""),
                    "confidence": claim.get("confidence", 1.0),
                    "evidence_sources": claim.get("evidence_sources", {})
                })

        # Interview segment scores
        segment_scores = {}
        if interview and interview.segment_scores:
            segment_scores = interview.segment_scores

        # Interviewer flags
        flags = []
        if interview and interview.interviewer_flags:
            flags = interview.interviewer_flags

        # Chronological timeline of events
        timeline = []
        for ev in events:
            timeline.append({
                "event_type": ev.event_type.value if hasattr(ev.event_type, 'value') else str(ev.event_type),
                "payload": ev.payload,
                "created_at": ev.created_at.isoformat()
            })

        # Fit score assessment
        fit_score = candidate.fit_score or 0.0
        recommendation = "HIRE" if fit_score >= 75 else "DISCUSS / MORE EVIDENCE" if fit_score >= 55 else "NO HIRE"

        next_steps = []
        if fit_score < 55:
            next_steps.append("Archive candidate details.")
            next_steps.append("Inform the candidate of the decision.")
        else:
            if len(flags) > 0:
                next_steps.append("Perform a targeted reference check on flagged competencies.")
                next_steps.append("Conduct an extra technical review panel to validate flags.")
            else:
                next_steps.append("Advance to Director or Executive panel.")
                next_steps.append("Initiate background check and reference validation.")

        return {
            "candidate_id": candidate_id,
            "candidate_name": candidate.name,
            "candidate_email": candidate.email,
            "role_title": role.title if role else "N/A",
            "project_name": project.name if project else "N/A",
            "company_name": project.company if project else "N/A",
            "fit_score": fit_score,
            "fit_score_breakdown": candidate.fit_score_breakdown,
            "claims": claims_summary,
            "segment_scores": segment_scores,
            "flags": flags,
            "events_timeline": timeline,
            "evaluation_status": interview.status.value if interview else "NO_INTERVIEW",
            "recommendation": recommendation,
            "next_steps": next_steps,
        }
