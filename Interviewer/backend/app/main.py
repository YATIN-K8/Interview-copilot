"""
AI Hiring Intelligence Agent — FastAPI Application Entry Point
"""

import base64
import hashlib
import hmac
import json
import logging
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import JSONResponse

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

# ─── Security & CORS (aligned with FINANCIAL_CHATBOT) ────────────────────────
allowed_origins = [
    origin.strip()
    for origin in settings.allowed_origins.split(",")
    if origin.strip()
]
if settings.frontend_url and settings.frontend_url not in allowed_origins:
    allowed_origins.append(settings.frontend_url)

app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=["localhost", "127.0.0.1", "*.localhost"],
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


def _verify_hs256_token(token: str, secret: str) -> dict | None:
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        header = json.loads(base64.urlsafe_b64decode(header_b64 + "=" * (-len(header_b64) % 4)))
        if header.get("alg") != "HS256":
            return None
        expected_sig = base64.urlsafe_b64encode(
            hmac.new(
                secret.encode("utf-8"),
                f"{header_b64}.{payload_b64}".encode("utf-8"),
                hashlib.sha256,
            ).digest()
        ).rstrip(b"=").decode("ascii")
        if not hmac.compare_digest(sig_b64, expected_sig):
            return None
        padded = payload_b64 + "=" * (-len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
        if not isinstance(payload.get("exp"), int) or payload["exp"] <= time.time():
            return None
        return payload
    except Exception:
        return None


@app.middleware("http")
async def verify_backend_token(request: Request, call_next):
    if request.method == "OPTIONS" or request.url.path in {
        "/",
        "/health",
        "/docs",
        "/redoc",
        "/openapi.json",
    }:
        return await call_next(request)

    secret = settings.api_token_secret
    if len(secret.strip()) < 32 or secret.startswith("change-me"):
        return JSONResponse({"detail": "Backend authentication unavailable."}, status_code=503)
    auth_header = request.headers.get("authorization", "")
    if not auth_header.startswith("Bearer "):
        return JSONResponse({"detail": "Missing Bearer token."}, status_code=401)
    claims = _verify_hs256_token(auth_header[7:], secret)
    if not claims or not isinstance(claims.get("uid"), str) or not claims["uid"].strip():
        return JSONResponse({"detail": "Invalid or expired token."}, status_code=401)
    if "scope" in claims and (
        claims["scope"] != "candidate"
        or request.method != "POST" or request.url.path != "/api/v1/meeting/token"
    ):
        return JSONResponse({"detail": "Invitation is valid only for room admission."}, status_code=403)
    request.state.user_claims = claims

    return await call_next(request)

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
