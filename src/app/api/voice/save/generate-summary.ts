import { generateValidatedReport } from "@/lib/ai/generate-validated-report";
import { svgDataUrlToPng } from "@/lib/ai/convert-svg";
import { getProvider, REPORT_MODEL } from "@/lib/ai/registry";
import { createLogger } from "@/lib/logger";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { liveGeneration } from "@/lib/ai/live";
const log = createLogger("voice-report");

export async function generateSummary(
  sessionId: string,
  interviewTitle: string,
  objective?: string | null,
  language?: string | null,
  questions?: { text: string; order: number; type?: string }[] | null,
  assessmentCriteria?: { name: string; description: string }[] | null,
  ownerUserId?: string,
): Promise<void> {
  try {
    if(!ownerUserId) throw Error("Missing interview owner");
    const {personal,delay}=await liveGeneration(sessionId,ownerUserId);
    if (delay) throw new Error("Interview generation allowance reached before summary generation.");
    const { data: allMessages, error: messageError } = await supabaseAdmin
      .from("messages")
      .select("*")
      .eq("sessionId", sessionId)
      .order("timestamp", { ascending: true });

    if (messageError) throw messageError;
    if (!allMessages?.some(message => message.role === "USER" && message.contentType === "TEXT")) {
      const { error } = await supabaseAdmin.from("sessions")
        .update({ voice_report_next_at: null }).eq("id", sessionId);
      if (error) throw error;
      log.info("No messages to summarize");
      return;
    }

    const whiteboardDrawingsRaw = allMessages
      .filter((m) => m.contentType === "WHITEBOARD" && m.whiteboardData)
      .map((m) => {
        const data = m.whiteboardData as Record<string, unknown>;
        return {
          label: (data.label as string) || "Untitled Drawing",
          imageDataUrl: m.whiteboardImageUrl ?? null,
        };
      });

    const whiteboardDrawings = await Promise.all(
      whiteboardDrawingsRaw.map(async (d) => ({
        ...d,
        imageDataUrl: d.imageDataUrl
          ? await svgDataUrlToPng(d.imageDataUrl)
          : null,
      })),
    );

    const codeSnippetsInput = allMessages
      .filter(
        (m) => (m.contentType as string) === "CODE" && m.whiteboardData,
      )
      .map((m) => {
        const data = m.whiteboardData as Record<string, unknown>;
        return {
          label: (data.label as string) || "Untitled Snippet",
          code: (data.code as string) || "",
          language: (data.language as string) || "plaintext",
        };
      })
      .filter((s) => s.code.trim().length > 0);

    const provider = personal ?? getProvider(REPORT_MODEL);
    const textMessages = allMessages
      .filter((m) => m.contentType === "TEXT")
      .map((m) => ({
        role: m.role === "USER" ? "user" : "assistant",
        content: m.content,
      }));
    const drawingsInput =
      whiteboardDrawings.length > 0 ? whiteboardDrawings : null;
    const codeInput = codeSnippetsInput.length > 0 ? codeSnippetsInput : null;

    const report = await generateValidatedReport(
      provider,
      REPORT_MODEL,
      !personal && !!process.env.OPENAI_API_KEY &&
        process.env.OPENAI_BASE_URL?.replace(/\/+$/, "") === "https://api.groq.com/openai/v1",
      [
      interviewTitle,
      textMessages,
      objective,
      assessmentCriteria,
      questions,
      language,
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

    const themeCount = report.themes.length;
    const insightCount = report.insights.keyInsights.length;
    const qEvalCount = report.insights.questionEvaluations?.length ?? 0;
    log.info(
      `Summary generated for session ${sessionId}: ` +
        `${themeCount} themes, ${insightCount} insights, ${qEvalCount} question evaluations`,
    );
  } catch (error) {
    // Keep the queue eligible for recovery, but stop advertising a running job.
    const { error: stateError } = await supabaseAdmin.from("sessions")
      .update({ voice_report_attempts: 1 }).eq("id",sessionId)
      .eq("status","COMPLETED").eq("voice_report_attempts",0).is("summary",null);
    if (stateError) log.error("Unable to update report state", stateError.code);
    log.error("Summary generation failed", error instanceof Error ? error.name : "unknown");
    throw error;
  }
}
