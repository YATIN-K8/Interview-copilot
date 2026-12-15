"""
Meeting Router — LiveKit token generation for native WebRTC video.
Generates short-lived access tokens that authorize participants
to join specific rooms.
"""

import base64
import hashlib
import hmac
import json
import time
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Depends, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.db import get_db
from app.models.project import Candidate, Interview, InterviewStatus
from pydantic import BaseModel
from livekit.api import AccessToken, VideoGrants

from app.config import get_settings

router = APIRouter(prefix="/api/v1/meeting", tags=["Meeting"])

settings = get_settings()


class TokenRequest(BaseModel):
    room_name: str
    participant_name: str
    is_moderator: bool = False


class TokenResponse(BaseModel):
    token: str
    livekit_url: str


def _encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


@router.post("/invite/{candidate_id}")
async def invite(candidate_id: str, db: AsyncSession = Depends(get_db)):
    if not await db.get(Candidate, candidate_id):
        raise HTTPException(status_code=404, detail="Candidate unavailable")
    header = _encode(b'{"alg":"HS256","typ":"JWT"}')
    payload = _encode(json.dumps({
        "uid": db.info["owner_id"], "room": candidate_id, "scope": "candidate",
        "exp": int(time.time()) + 7200,
    }).encode())
    message = f"{header}.{payload}"
    signature = hmac.new(settings.api_token_secret.encode(), message.encode(), hashlib.sha256)
    return {"invite": f"{message}.{_encode(signature.digest())}"}


@router.post("/token", response_model=TokenResponse)
async def create_meeting_token(req: TokenRequest, request: Request, db: AsyncSession = Depends(get_db)):
    """Generate a LiveKit access token for a participant to join a room."""
    claims = request.state.user_claims
    if claims.get("scope") == "candidate" and (
        claims.get("room") != req.room_name or req.is_moderator
    ):
        raise HTTPException(status_code=403, detail="Invalid invitation")
    room = await db.scalar(select(Interview.id).where(
        Interview.candidate_id == req.room_name, Interview.status == InterviewStatus.IN_PROGRESS
    ))
    if not room:
        raise HTTPException(status_code=404, detail="Interview unavailable")
    is_dev = settings.app_env == "development"
    effective_api_key = settings.livekit_api_key or ("devkey" if is_dev else None)
    effective_api_secret = settings.livekit_api_secret or ("secret_livekit_dev_fallback_key_12345" if is_dev else None)
    effective_livekit_url = settings.livekit_url or ("ws://localhost:7880" if is_dev else "")

    if not effective_api_key or not effective_api_secret:
        raise HTTPException(
            status_code=500,
            detail="LiveKit credentials not configured. Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET in .env",
        )

    # Create an access token with video grants
    token = (
        AccessToken(effective_api_key, effective_api_secret)
        .with_identity(str(uuid4()))
        .with_name(req.participant_name)
        .with_grants(
            VideoGrants(
                room_join=True,
                room=f"antifirm-interview-{req.room_name}",
                can_publish=True,
                can_subscribe=True,
                can_publish_data=True,
            )
        )
    )

    jwt_token = token.to_jwt()

    return TokenResponse(
        token=jwt_token,
        livekit_url=effective_livekit_url,
    )
