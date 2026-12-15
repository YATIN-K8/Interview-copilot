import { generateValidatedReport } from "@/lib/ai/generate-validated-report";
import { liveGeneration } from "@/lib/ai/live";
import { svgDataUrlToPng } from "@/lib/ai/convert-svg";
import { createLogger } from "@/lib/logger";
import { getProvider, REPORT_MODEL } from "@/lib/ai/registry";
import { getAuthUser } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { NextResponse } from "next/server";

const log = createLogger("api/ai/summarize");

export async function POST(req: Request) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { sessionId } = await req.json();

  try {
    const { data: interviewSession } = await supabaseAdmin
      .from("sessions")
      .select(
        `*, interview:interviews!inner(title, userId, projectId, objective, language, assessmentCriteria, questions(text, order, type)), messages(*)`,
      )
      .eq("id", sessionId)
      .order("order", { referencedTable: "interviews.questions", ascending: true })
      .order("timestamp", { referencedTable: "messages", ascending: true })
      .single();

    if (
      !interviewSession ||
      (interviewSession.interview as { userId: string }).userId !== user.id
    ) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }


    if (interviewSession.status !== "COMPLETED") {
      return NextResponse.json({ error: "End the interview before generating its report." }, { status: 409 });
    }

    if (interviewSession.summary) {
      const { summary, themes, sentiment, insights } = interviewSession;
      return NextResponse.json({ summary, themes, sentiment, ...insights });
    }
    const { personal, delay } = await liveGeneration(sessionId,user.id);
    if (delay) return NextResponse.json({error:"Report allowance reached."},{status:429,headers:{"Retry-After":String(delay)}});
    const interview = interviewSession.interview as {
      title: string;
      userId: string;
      projectId: string;
      objective: string | null;
      language: string;
      assessmentCriteria: { name: string; description: string }[] | null;
      questions: { text: string; order: number; type?: string }[];
    };

    const msgs = (interviewSession.messages ?? []) as {
      contentType: string;
      whiteboardData: Record<string, unknown> | null;
      whiteboardImageUrl: string | null;
      role: string;
      content: string;
    }[];

    const criteria = interview.assessmentCriteria;

    const whiteboardDrawingsRaw = msgs
      .filter((m) => m.contentType === "WHITEBOARD" && m.whiteboardData)
      .map((m) => ({
        label: (m.whiteboardData?.label as string) || "Untitled Drawing",
        imageDataUrl: m.whiteboardImageUrl ?? null,
      }));

    const whiteboardDrawings = await Promise.all(
      whiteboardDrawingsRaw.map(async (d) => ({
        ...d,
        imageDataUrl: d.imageDataUrl
          ? await svgDataUrlToPng(d.imageDataUrl)
          : null,
      })),
    );

    const codeSnippetsInput = msgs
      .filter((m) => m.contentType === "CODE" && m.whiteboardData)
      .map((m) => ({
        label: (m.whiteboardData?.label as string) || "Untitled Snippet",
        code: (m.whiteboardData?.code as string) || "",
        language: (m.whiteboardData?.language as string) || "plaintext",
      }))
      .filter((s) => s.code.trim().length > 0);

    const provider = personal ?? getProvider(REPORT_MODEL);
    const textMessages = msgs
      .filter((m) => m.contentType === "TEXT")
      .map((m) => ({ role: m.role, content: m.content }));
    const drawingsInput =
      whiteboardDrawings.length > 0 ? whiteboardDrawings : null;
    const codeInput = codeSnippetsInput.length > 0 ? codeSnippetsInput : null;

    const report = await generateValidatedReport(
      provider,
      REPORT_MODEL,
      !personal && !!process.env.OPENAI_API_KEY &&
        process.env.OPENAI_BASE_URL?.replace(/\/+$/, "") === "https://api.groq.com/openai/v1",
      [
      interview.title,
      textMessages,
      interview.objective,
      criteria,
      interview.questions,
      interview.language,
      drawingsInput,
      codeInput,
      ],
    );
    const { error: reportError } = await supabaseAdmin
      .from("sessions")
      .update(report)
      .eq("id", sessionId)
      .eq("status", "COMPLETED")
      .is("summary", null);
    if (reportError) throw reportError;

    return NextResponse.json({ ...report.insights, summary: report.summary, themes: report.themes, sentiment: report.sentiment });
  } catch (error) {
    log.error("Summary generation error", error instanceof Error ? error.name : "unknown");
    return NextResponse.json(
      { error: "Failed to generate summary" },
      { status: 500 },
    );
  }
}
