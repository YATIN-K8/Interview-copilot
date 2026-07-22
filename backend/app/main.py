"""
AI Hiring Intelligence Agent — FastAPI Application Entry Point
"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import init_db
from app.routers import jd, resume, dashboard, interview, meeting

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup: initialize DB tables (dev only — use Alembic in prod)."""
    logger.info("Starting AI Hiring Intelligence Agent API")
    if settings.app_env == "development":
        try:
            await init_db()
            logger.info("Database tables initialized")
        except Exception as e:
            logger.warning(
                "DB init failed (is Postgres running?): %s — "
                "DB-dependent endpoints will error, but /api/v1/jd/analyze and /health still work.",
                e,
            )
    yield
    logger.info("Shutting down")


app = FastAPI(
    title="AI Hiring Intelligence Agent",
    description=(
        "Evidence-based AI hiring platform — JD Analysis, Resume Intelligence, "
        "Interview Copilot, and Explainable Scoring."
    ),
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

# ─── CORS ─────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.frontend_url,
        "http://localhost:3000",   # Interview Copilot Next.js
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Routers ──────────────────────────────────────────────────────────────────
app.include_router(jd.router)
app.include_router(resume.router)
app.include_router(dashboard.router)
app.include_router(interview.router)
app.include_router(meeting.router)


# ─── Health ───────────────────────────────────────────────────────────────────
@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok", "service": "ai-hiring-agent", "version": "0.1.0"}


@app.get("/", tags=["Health"])
async def root():
    return {
        "message": "AI Hiring Intelligence Agent API",
        "docs": "/docs",
        "phase": "Phase 1 — JD Analyzer + Resume Intelligence + Dashboard",
    }
