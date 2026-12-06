import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { generateSummary } from "../save/generate-summary";

export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorization = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || authorization.length !== expected.length || !timingSafeEqual(authorization, expected)) {
    return new NextResponse(null, { status: 401 });
  }

  const { data: ids, error } = await supabaseAdmin.rpc("claim_voice_reports", { p_limit: 2 });
  if (error) return NextResponse.json({ error: "Report queue unavailable" }, { status: 503 });

  const results = await Promise.allSettled((ids as string[]).map(async (id) => {
    const { data, error: loadError } = await supabaseAdmin.from("sessions")
      .select("summary, interview:interviews!inner(title,objective,language,userId,projectId,assessmentCriteria,questions(text,order,type))")
      .eq("id", id).single();
    if (loadError || !data) throw loadError ?? new Error("Interview was deleted");
    if (data.summary) return;
    const interview = data.interview as unknown as {
      title: string;
      objective: string | null;
      language: string;
      userId: string;
      projectId?: string;
      assessmentCriteria?: { name: string; description: string }[];
      questions: { text: string; order: number; type?: string }[];
    };
    await generateSummary(id, interview.title, interview.objective, interview.language,
      interview.questions, interview.assessmentCriteria, interview.userId);
  }));
  return NextResponse.json({ claimed: results.length, failed: results.filter(result => result.status === "rejected").length });
}
