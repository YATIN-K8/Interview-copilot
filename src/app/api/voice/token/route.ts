import { hasCandidateSession } from "@/lib/candidate-session";
import { NextResponse } from "next/server";
import { z } from "zod";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { issueVoiceRelayTicket } from "@/lib/voice/server-relay-ticket";

const inputSchema = z.object({
  interviewId: z.string().uuid(),
  sessionId: z.string().uuid(),
  purpose: z.enum(["interview", "mic_test"]).default("interview"),
});

export async function POST(req: Request) {
  const input = inputSchema.safeParse(await req.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Invalid session" }, { status: 400 });

  const { sessionId, interviewId, purpose } = input.data;
  if (!hasCandidateSession(sessionId)) return NextResponse.json({ error: "Interview access required" }, { status: 403 });
  const { data: session, error } = await supabaseAdmin
    .from("sessions")
    .select("status, currentQuestionId, interview:interviews!inner(title, objective, aiName, aiTone, userId, projectId, language, followUpDepth, voiceEnabled, questions(id, text, description, options, order))")
    .eq("id", sessionId)
    .eq("interviewId", interviewId)
    .single();
  if (error || !session) return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
  if (session.status !== "IN_PROGRESS") return NextResponse.json({ error: "This interview session has ended" }, { status: 409 });

  const interview = session.interview as unknown as {
    title: string; aiName: string; voiceEnabled: boolean; userId?: string; projectId?: string;
    questions: { id: string; order: number }[];
  };
  if (!interview?.voiceEnabled) return NextResponse.json({ error: "Voice is unavailable for this interview" }, { status: 409 });
  const orderedQuestions = [...interview.questions].sort((a, b) => a.order - b.order);
  const currentIndex = orderedQuestions.findIndex((question) => question.id === session.currentQuestionId);
  const startQuestionIndex = currentIndex >= 0 ? currentIndex : 0;
  const { userId, projectId, ...plan } = interview;
  const context = { ...plan, startQuestionIndex };
  let scopeId = userId;
  if (projectId) {
    const { data: project, error: projectError } = await supabaseAdmin
      .from("projects").select("organizationId").eq("id", projectId).maybeSingle();
    if (projectError) return NextResponse.json({ error: "Voice admission is unavailable" }, { status: 503 });
    scopeId = project?.organizationId ?? userId;
  }
  const secret = process.env.VOICE_RELAY_SECRET;
  if (!secret) return NextResponse.json({ error: "Voice relay is unavailable" }, { status: 503 });
  return NextResponse.json({
    ticket: issueVoiceRelayTicket(sessionId, purpose, secret, purpose === "interview" ? context : undefined,
      userId && scopeId ? { ownerId: userId, scopeId } : undefined),
  });
}
