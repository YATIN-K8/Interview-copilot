import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { canAccessHumanInterview, getInterviewByCandidate } from "@/lib/interviewer-db";
import { z } from "zod";
import { createHmac, timingSafeEqual } from "node:crypto";
import { AccessToken } from "livekit-server-sdk";

// POST /api/interviewer/meeting/token

export async function POST(req: NextRequest) {
  const input = z.object({room_name: z.string().uuid(), participant_name: z.string().trim().min(1).max(120), is_moderator: z.boolean().default(false), invite: z.string().max(96).optional(), issueInvite: z.boolean().optional()}).safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Invalid interview room" }, { status: 400 });
  const { room_name, participant_name, is_moderator } = input.data;
  const user = is_moderator ? await getAuthUser() : null;
  if (is_moderator && !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const interview = await getInterviewByCandidate(room_name);
  if (!interview || interview.status !== "in_progress" || interview.meet_room_slug || (user && !await canAccessHumanInterview(interview, user.id)))
    return NextResponse.json({ error: "Interview room not found" }, { status: 404 });

  const apiKey = process.env.HUMAN_INTERVIEW_LIVEKIT_API_KEY || process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.HUMAN_INTERVIEW_LIVEKIT_API_SECRET || process.env.LIVEKIT_API_SECRET;
  const livekitUrl = process.env.HUMAN_INTERVIEW_LIVEKIT_URL || process.env.LIVEKIT_URL || "";

  const isDev = process.env.NODE_ENV !== "production";
  const effectiveApiKey = apiKey || (isDev ? "devkey" : "");
  const effectiveApiSecret = apiSecret || (isDev ? "secret_livekit_dev_fallback_key_12345" : "");
  const effectiveLivekitUrl = livekitUrl || (isDev ? "ws://localhost:7880" : "");

  if (!effectiveApiKey || !effectiveApiSecret) {
    return NextResponse.json(
      { error: "LiveKit credentials not configured. Set LIVEKIT_API_KEY and LIVEKIT_API_SECRET in .env.local" },
      { status: 501 }
    );
  }

  // Bind legacy invitations to a single interview, never the reusable candidate ID alone.
  const sign = (expiry: string) => createHmac("sha256", effectiveApiSecret)
    .update(JSON.stringify(["legacy-room-v1", interview.id, room_name, expiry])).digest();
  if (is_moderator && input.data.issueInvite) {
    const expiry = String(Date.now() + 2 * 60 * 60 * 1000);
    return NextResponse.json({ invite: expiry + "." + sign(expiry).toString("hex") },
      { headers: { "Cache-Control": "no-store" } });
  }
  if (!is_moderator) {
    const parts = /^(\d{13})\.([a-f0-9]{64})$/.exec(input.data.invite ?? "");
    if (!parts || Number(parts[1]) <= Date.now() ||
        !timingSafeEqual(sign(parts[1]), Buffer.from(parts[2], "hex")))
      return NextResponse.json({ error: "Please request a fresh interview invite." }, { status: 403 });
  }

  const token = new AccessToken(effectiveApiKey, effectiveApiSecret, {
    ttl: "2h",
    identity: `${is_moderator ? "interviewer" : "candidate"}-${crypto.randomUUID()}`,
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

  return NextResponse.json({
    token: jwt,
    livekit_url: effectiveLivekitUrl,
    is_mock: isDev && (!apiKey || !apiSecret),
  });
}
