"""
Meeting Router — LiveKit token generation for native WebRTC video.
Generates short-lived access tokens that authorize participants
to join specific rooms.
"""

from fastapi import APIRouter, HTTPException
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


@router.post("/token", response_model=TokenResponse)
async def create_meeting_token(req: TokenRequest):
    """Generate a LiveKit access token for a participant to join a room."""
    if not settings.livekit_api_key or not settings.livekit_api_secret:
        raise HTTPException(
            status_code=500,
            detail="LiveKit credentials not configured. Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET in .env",
        )

    # Create an access token with video grants
    token = (
        AccessToken(settings.livekit_api_key, settings.livekit_api_secret)
        .with_identity(req.participant_name)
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
        livekit_url=settings.livekit_url,
    )
