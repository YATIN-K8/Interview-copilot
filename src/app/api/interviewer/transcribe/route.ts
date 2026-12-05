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
    const delay = await reserveUsage(user.id, "transcription");
    if (delay) return NextResponse.json({ error: "Transcription allowance reached." }, { status: 429, headers: { "Retry-After": String(delay) } });
    const apiKey = process.env.OPENAI_API_KEY;
    const baseUrl = (process.env.OPENAI_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, "");

    if (!apiKey) {
      return NextResponse.json({ error: "Missing API key in environment" }, { status: 500 });
    }

    // Forward to Groq Whisper
    const groqFormData = new FormData();
    groqFormData.append("file", file, "audio.webm");
    groqFormData.append("model", "whisper-large-v3-turbo");
    groqFormData.append("language", "en");
    groqFormData.append("response_format", "json");

    const groqRes = await fetch(`${baseUrl}/audio/transcriptions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: groqFormData,
    });

    if (!groqRes.ok) {
      const errText = await groqRes.text();
      console.error("[Transcribe API] Groq STT error:", errText);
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
      text: cleanText,
      speaker,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    });
  } catch (error) {
    console.error("[Transcribe API] Error:", error);
    return NextResponse.json({ error: "Internal transcription error" }, { status: 500 });
  }
}
