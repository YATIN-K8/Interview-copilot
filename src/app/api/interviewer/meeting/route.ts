import { NextRequest, NextResponse } from "next/server";
import { AccessToken, VideoGrant } from "livekit-server-sdk";

// POST /api/interviewer/meeting/token

export async function POST(req: NextRequest) {
  const { room_name, participant_name, is_moderator = false } = await req.json();

  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;
  const livekitUrl = process.env.LIVEKIT_URL ?? "";

  if (!apiKey || !apiSecret) {
    return NextResponse.json(
      { error: "LiveKit credentials not configured. Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET in .env.local" },
      { status: 501 }
    );
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: participant_name,
    name: participant_name,
  });

  token.addGrant({
    roomJoin: true,
    room: `copilot-interview-${room_name}`,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const jwt = await token.toJwt();

  return NextResponse.json({ token: jwt, livekit_url: livekitUrl });
}
