import { waitUntil } from "@vercel/functions";
import { finishInterview } from "@/lib/finish-interview";
import { hasCandidateSession } from "@/lib/candidate-session";
import { createLogger } from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { generateSummary } from "./generate-summary";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  handleVoiceSave,
  type ActivitySegment,
  type CompletionSession,
  type ProgressSession,
  type VoiceSaveOps,
} from "./logic";

export const maxDuration = 60;

const log = createLogger("api/voice/save");
const payloadSchema = z.object({
  sessionId: z.string().uuid(),
  complete: z.boolean().optional(),
  currentQuestionIndex: z.number().int().nonnegative().optional(),
  messages: z.array(z.object({
    id: z.string().uuid().optional(),
    timestamp: z.string().datetime().optional(),
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1).max(20000),
    questionId: z.string().uuid().optional(),
    source: z.enum(["voice", "chat"]).optional(),
  })).max(500).optional(),
});
function messageRows(sessionId: string, messages: Parameters<VoiceSaveOps["insertMessages"]>[1]) {
  // A batch insert otherwise assigns every missing timestamp the same database time.
  const first = Date.now() - messages.length + 1;
  return messages.map((m, index) => ({
        id: m.id ?? crypto.randomUUID(),
        timestamp: m.timestamp ?? new Date(first + index).toISOString(),
        sessionId,
        role: m.role === "user" ? ("USER" as const) : ("ASSISTANT" as const),
        content: m.content,
        contentType: "TEXT" as const,
        questionId: m.questionId || null,
        wordCount: m.content.split(/\s+/).length,
        transcription: m.source === "chat" ? "chat" : null,
      }));
}
const voiceSaveOps: VoiceSaveOps = {
  async saveProgress(sessionId, questionId, messages, at) {
    const { error } = await supabaseAdmin.rpc("save_voice_progress", {
      p_session_id: sessionId, p_question_id: questionId,
      p_messages: messageRows(sessionId, messages), p_timestamp: at,
    });
    if (error) throw error;
  },
  async insertMessages(sessionId, messages) {
    const { error } = await supabaseAdmin.from("messages").upsert(
      messageRows(sessionId, messages),
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (error) throw error;
  },
  async loadSessionForCompletion(sessionId) {
    const { data, error } = await supabaseAdmin
      .from("sessions")
      .select(
        `*, interview:interviews!inner(title, objective, language, userId, projectId, assessmentCriteria, questions(text, order, type))`,
      )
      .eq("id", sessionId)
      .order("order", {
        referencedTable: "interviews.questions",
        ascending: true,
      })
      .maybeSingle();
    if (error) throw error;

    return (data as CompletionSession | null) ?? null;
  },
  async loadActivitySegments(sessionId) {
    const { data, error } = await supabaseAdmin
      .from("sessions")
      .select("activitySegments")
      .eq("id", sessionId)
      .maybeSingle();
    if (error) throw error;
    return ((data?.activitySegments as ActivitySegment[]) ?? []);
  },
  async closeOpenSegments(sessionId, now) {
    const { data, error } = await supabaseAdmin
      .from("sessions")
      .select("activitySegments")
      .eq("id", sessionId)
      .maybeSingle();
    if (error) throw error;
    const segments = ((data?.activitySegments as ActivitySegment[]) ?? []);
    const closed = segments.map((s) =>
      s.leftAt === null ? { ...s, leftAt: now } : s,
    );
    return closed;
  },
  finish: (id, end, duration, closeAt) =>
    finishInterview(supabaseAdmin, id, end, duration, { closeAt }),
  async loadMessageTimestamps(sessionId) {
    const { data, error } = await supabaseAdmin
      .from("messages")
      .select("timestamp")
      .eq("sessionId", sessionId)
      .order("timestamp", { ascending: true });

    if (error) throw error;
    return (data ?? []).map((r) => r.timestamp as string);
  },
  async loadSessionForProgress(sessionId) {
    const { data, error } = await supabaseAdmin
      .from("sessions")
      .select(`*, interview:interviews!inner(questions(*))`)
      .eq("id", sessionId)
      .order("order", {
        referencedTable: "interviews.questions",
        ascending: true,
      })
      .maybeSingle();
    if (error) throw error;

    return (data as ProgressSession | null) ?? null;
  },
  async updateSession(sessionId, payload) {
    const { error } = await supabaseAdmin.from("sessions").update(payload)
      .eq("id", sessionId).eq("status", "IN_PROGRESS");
    if (error) throw error;
  },
  generateSummary(...args: Parameters<typeof generateSummary>) {
    const job = generateSummary(...args);
    waitUntil(job);
    return job;
  },
  log,
  now: () => new Date(),
};

/**
 * POST /api/voice/save
 * Save voice interview messages, optionally complete the session,
 * and fire-and-forget an AI summary/analysis so the interviewee isn't blocked.
 */
export async function POST(req: Request) {
  const parsed = payloadSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid interview data" }, { status: 400 });
  if (!await hasCandidateSession(parsed.data.sessionId)) return NextResponse.json({ error: "Interview access required" }, { status: 403 });
  const result = await handleVoiceSave(parsed.data, voiceSaveOps);
  return NextResponse.json(result.body, { status: result.status });
}
