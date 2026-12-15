import { transcribeWithFallback } from "@/lib/ai/whisper-fallback";
import {localTrial} from "@/lib/ai/local-trial";
import { readConnection } from "@/lib/ai/personal";
import { technicalSpelling } from "@/training/lib/conversation";
import { prisma } from "@/training/lib/db";
import { reserveUsage } from "@/lib/usage-admission";
import { getAuthUser } from "@/lib/auth";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { searchParams } = new URL(req.url);
    const speaker = searchParams.get("speaker") || "candidate";

    const formData = await req.formData();
    const file = formData.get("file") as Blob | null;

    if (!file) {
      return NextResponse.json({ error: "No audio file provided" }, { status: 400 });
    }

    if (file.size > 12 * 1024 * 1024) return NextResponse.json({ error: "Audio too large" }, { status: 413 });
    const connection = await readConnection(user);
    const own = connection?.speech && connection.provider === "groq";
    const delay = await reserveUsage(user.id, own ? "api" : "transcription");
    if (delay) return NextResponse.json({ error: "Transcription allowance reached." }, { status: 429, headers: { "Retry-After": String(delay) } });
    const trial=connection?undefined:localTrial(user.id);
    const apiKey = own ? connection.key : trial?.key??process.env.OPENAI_API_KEY;
    const baseUrl = own ? "https://api.groq.com/openai/v1" : (process.env.OPENAI_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, "");

    if (!apiKey) {
      return NextResponse.json({ error: "Missing API key in environment" }, { status: 500 });
    }

    // Forward to Groq Whisper
    const groqFormData = new FormData();
    groqFormData.append("file", file, "audio.webm");
    const id=formData.get("sessionId");
    const practice=typeof id==="string" && id.length<=100 && formData.get("language")==="en"
      ? await prisma.session.findFirst({where:{id,userId:user.id,completedAt:null},select:{messages:{where:{messageType:"question"},orderBy:{questionIndex:"desc"},take:1,select:{content:true}}}})
      : null;
    groqFormData.append("model", "whisper-large-v3-turbo");
    groqFormData.append("language", formData.get("language") === "es" ? "es" : "en");
    groqFormData.append("response_format", "json");

    const groqRes = await transcribeWithFallback(groqFormData, body => fetch(`${trial?.base??baseUrl}/audio/transcriptions`, {
      method: "POST", redirect:"error", cache:"no-store",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body,
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(20000)]),
    }), !own && !trial && baseUrl === "https://api.groq.com/openai/v1");

    if (!groqRes.ok) {
      await groqRes.body?.cancel();
      return NextResponse.json({ error: "Transcription failed" }, { status: groqRes.status });
    }

    const data = (await groqRes.json()) as { text?: string };
    const rawText = data.text?.trim() || "";

    // Filter hallucinations
    const hallucinations = new Set([
      "thank you.", "thank you", "thanks.", "thanks",
      "thank you for watching.", "bye.", "bye", "goodbye.", "goodbye",
      "you", "the end.", "subscribe.", ".", "..", "...",
    ]);

    const isHallucination = !rawText || hallucinations.has(rawText.toLowerCase());
    const cleanText = isHallucination ? "" : rawText;

    return NextResponse.json({
      text: practice ? technicalSpelling(practice.messages[0]?.content??"",cleanText) : cleanText,
      speaker,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    });
  } catch {
    return NextResponse.json({ error: "Internal transcription error" }, { status: 500 });
  }
}
