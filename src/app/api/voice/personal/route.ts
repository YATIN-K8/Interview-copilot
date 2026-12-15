import {localProvider,localTrial} from "@/lib/ai/local-trial";
import { z } from "zod";
import { supabaseAdmin as db } from "@/lib/supabase/admin";
import { reportTicket } from "@/lib/human-meet";
import { scopeSecret, verifyCall } from "@/lib/voice/ai-signature";
import { liveConnection } from "@/lib/ai/live";
import { personalProvider } from "@/lib/ai/personal-provider";
import { reserveUsage } from "@/lib/usage-admission";
import { synthesizeInterviewSpeech, SpeechLimited } from "../../../../../server/interview-speech";
export const maxDuration = 60;
const base = "https://api.groq.com/openai/v1";
const schema = z
  .object({
    kind: z.enum(["voice", "meet"]),
    id: z.string().uuid(),
    action: z.enum(["chat", "stt", "tts", "mic_stt"]),
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant", "system"]),
          content: z.string().max(200000),
        }),
      )
      .min(1)
      .max(32)
      .optional(),
    audio: z.string().max(4000000).optional(),
    language: z
      .string()
      .regex(/^[a-z]{2}$/)
      .optional(),
    text: z.string().min(1).max(1200).optional(),
    tokens: z.number().int().min(1).max(4000).optional(),
  })
  .strict();
function deny(status = 403) {
  return new Response(null, { status });
}
function ok(data: unknown) {
  return Response.json(data, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(req: Request) {
  try {
    const sig = req.headers.get("x-ai-signature") || "";
    if (sig.length !== 115 || !req.body) return deny();
    const reader = req.body.getReader(),
      parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > 4100000) {
        await reader.cancel();
        return deny(413);
      }
      parts.push(value);
    }
    const body = Buffer.concat(parts).toString();
    const parsed = schema.safeParse(JSON.parse(body));
    if (!parsed.success) return deny(400);
    const { id, kind, action, messages, audio, text, tokens, language } =
      parsed.data;
    let owner: string;
    if (kind === "voice") {
      const secret = process.env.VOICE_RELAY_SECRET;
      if (!secret || !verifyCall(scopeSecret(secret, "voice:" + id), body, sig))
        return deny();
      const { data } = await db
        .from("sessions")
        .select("interview:interviews!inner(userId)")
        .eq("id", id)
        .eq("status", "IN_PROGRESS")
        .maybeSingle();
      owner = (data?.interview as unknown as { userId: string })?.userId;
      if (!owner) return deny();
      // A microphone check should not start the interview clock.
      if (action !== "mic_stt") {
        const clock = await db.rpc("interview_clock", { p_session: id });
        if (clock.error || !(clock.data > 0)) return deny();
      } else if (!audio || audio.length > 512000) return deny(400);
    } else {
      if (action === "tts" || action === "mic_stt") return deny();
      const { data } = await db
        .from("interviewer_interviews")
        .select("meet_host_user_id,meet_report")
        .eq("id", id)
        .maybeSingle();
      owner = data?.meet_host_user_id;
      if (
        !owner ||
        data?.meet_report ||
        !verifyCall(scopeSecret(reportTicket(id, owner), action), body, sig)
      )
        return deny();
    }
    const c = await liveConnection(kind, id, owner);
    const local=c?undefined:localTrial(owner);
    if (!c && !local) return deny();
    const feature=action==="chat"?"generation":action==="tts"?"tts":"transcription";
    if (await reserveUsage(c?"personal:"+owner:owner, c?"api":feature, !c&&action==="tts"?Math.max(1,Math.ceil((text?.length||1)/200)):1))return deny(429);
    const claim = await db
      .from("live_ai_receipts")
      .insert({ nonce: sig.split(".")[1] });
    if (claim.error) return deny(409);
    if (action === "chat" && messages) {
      const provider=c?personalProvider(c):localProvider(owner,kind==="voice"?"interviewer":(tokens??0)>900?"report":"copilot");
      if(!provider)return deny();
      const reply = await provider.generateResponse({
        messages,
        maxTokens: tokens ?? 900,
        temperature: kind === "meet" ? 0 : 0.3,
        json: true,
      });
      return ok({ choices: [{ message: { content: reply.content } }] });
    }
    if (c && (!c.speech || c.provider !== "groq")) return deny();
    const credentials=local ?? (c?{base,key:c.key}:undefined);
    if(!credentials)return deny();
    if (action === "tts" && text) {
      const pcm = await synthesizeInterviewSpeech(
        text,
        credentials.base,
        credentials.key,
        req.signal,
      );
      return ok({ pcm: pcm.toString("base64") });
    }
    if ((action === "stt" || action === "mic_stt") && audio) {
      const wav = Buffer.from(audio, "base64");
      if (
        wav.toString("ascii", 0, 4) !== "RIFF" ||
        wav.toString("ascii", 8, 12) !== "WAVE"
      )
        return deny(400);
      const form = new FormData();
      form.set(
        "file",
        new Blob([new Uint8Array(wav)], { type: "audio/wav" }),
        "speech.wav",
      );
      form.set("model", "whisper-large-v3-turbo");
      form.set("temperature", "0");
      if (language) form.set("language", language);
      const result = await fetch(credentials.base + "/audio/transcriptions", {
        method: "POST",
        body: form,
        headers: { Authorization: "Bearer " + credentials.key },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.any([req.signal, AbortSignal.timeout(20000)]),
      });
      if (!result.ok) return deny(result.status === 429 ? 429 : 502);
      return ok({ text: (await result.json()).text });
    }
    return deny(400);
  } catch (error) {
    if (error instanceof SpeechLimited) {
      const seconds = Math.max(1, Math.ceil((error.retryAt - Date.now()) / 1000));
      return new Response(null, { status: 429, headers: { "Retry-After": String(seconds) } });
    }
    return deny(503);
  }
}
