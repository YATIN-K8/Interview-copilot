"""
JD Router — /api/v1/jd

Endpoints:
  POST /analyze          — Two-pass Gemini extraction of a raw JD
  POST /projects         — Create a project
  POST /projects/{id}/roles — Create a role, trigger JD analysis, store rubric
  GET  /projects         — List all projects
  GET  /projects/{id}/roles — List roles for a project
"""

import logging
import pathlib
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db import get_db
from app.models import Project, Role
from app.schemas.jd import (
    JDAnalyzeRequest, JDAnalyzeResponse,
    ProjectCreate, ProjectResponse,
    RoleCreate, RoleResponse,
)
from app.services.jd_analyzer import analyze_jd

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/v1/jd", tags=["JD Analyzer"])


# ─── Ad-hoc JD Analysis (no DB storage) ──────────────────────────────────────

@router.post("/analyze", response_model=JDAnalyzeResponse)
async def analyze_jd_endpoint(req: JDAnalyzeRequest):
    """Run the two-pass JD analysis and return the rubric. Does not persist anything."""
    try:
        return await analyze_jd(req.jd_text, req.role_title)
    except Exception as e:
        logger.error("JD analysis failed: %s", e)
        raise HTTPException(status_code=500, detail="JD analysis failed") from e


@router.post("/parse-file")
async def parse_jd_file(file: UploadFile = File(...)):
    """Extract raw text from a PDF, DOCX, or TXT JD file."""
    filename = file.filename or "jd.txt"
    suffix = pathlib.Path(filename).suffix.lower()
    
    if suffix not in (".pdf", ".docx", ".doc", ".txt"):
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{suffix}'. Please upload PDF, DOCX, or TXT."
        )
        
    try:
        limit = 10 * 1024 * 1024
        content = await file.read(limit + 1)
        if len(content) > limit:
            raise HTTPException(status_code=413, detail="Job description exceeds 10 MB")
        if suffix == ".txt":
            try:
                text = content.decode("utf-8")
            except UnicodeDecodeError:
                text = content.decode("latin-1")
        else:
            from app.services.resume_parser import extract_text
            text = extract_text(content, filename)
            
        if not text.strip():
            raise ValueError("The uploaded document is empty or text could not be extracted.")
            
        return {"text": text}
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Failed to parse JD file: %s", e)
        raise HTTPException(status_code=500, detail="Unable to process the job description") from e


# ─── Projects ─────────────────────────────────────────────────────────────────

@router.post("/projects", response_model=ProjectResponse, status_code=201)
async def create_project(body: ProjectCreate, db: AsyncSession = Depends(get_db)):
    project = Project(owner_id=db.info["owner_id"], name=body.name, company=body.company, headcount=body.headcount)
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return ProjectResponse(
        id=project.id,
        name=project.name,
        company=project.company,
        headcount=project.headcount,
        created_at=project.created_at.isoformat(),
    )


@router.get("/projects", response_model=list[ProjectResponse])
async def list_projects(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Project).order_by(Project.created_at.desc()))
    projects = result.scalars().all()
    return [
        ProjectResponse(
            id=p.id, name=p.name, company=p.company,
            headcount=p.headcount, created_at=p.created_at.isoformat()
        )
        for p in projects
    ]


# ─── Roles ────────────────────────────────────────────────────────────────────

@router.post("/projects/{project_id}/roles", response_model=RoleResponse, status_code=201)
async def create_role(
    project_id: str,
    body: RoleCreate,
    db: AsyncSession = Depends(get_db),
):
    """Create a role, run JD analysis, persist the rubric and weights."""
    # Verify project exists
    project = await db.get(Project, project_id)
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Run JD analysis
    try:
        jd_result = await analyze_jd(body.jd_text, body.title)
    except Exception as e:
        raise HTTPException(status_code=500, detail="JD analysis failed") from e

    weights = body.weights or {
        "Skill Relevance": 30.0,
        "Project Relevance": 30.0,
        "Experience Relevance": 40.0
    }

    role = Role(
        project_id=project_id,
        title=body.title,
        jd_raw=body.jd_text,
        rubric=jd_result.rubric.model_dump(),
        role_category=jd_result.rubric.role_category,
        weights=weights,
    )
    db.add(role)
    await db.commit()
    await db.refresh(role)

    return RoleResponse(
        id=role.id,
        project_id=role.project_id,
        title=role.title,
        role_category=role.role_category,
        rubric=role.rubric,
        weights=role.weights,
    )


@router.get("/projects/{project_id}/roles", response_model=list[RoleResponse])
async def list_roles(project_id: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Role).where(Role.project_id == project_id).order_by(Role.created_at.desc())
    )
    roles = result.scalars().all()
    return [
        RoleResponse(
            id=r.id,
            project_id=r.project_id,
            title=r.title,
            role_category=r.role_category,
            rubric=r.rubric,
            weights=r.weights,
        )
        for r in roles
    ]
