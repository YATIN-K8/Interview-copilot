import {localTrial} from "@/lib/ai/local-trial";
import { groqConfig } from "../../../../../../server/groq-config";
import { speechText } from "@/training/lib/conversation";
import { readConnection } from "@/lib/ai/personal";
import { auth } from "@/training/lib/auth";
import { reserveUsage } from "@/lib/usage-admission";
import { synthesizeInterviewSpeech } from "../../../../../../server/interview-speech";

async function localSpeech(text: string, signal: AbortSignal) {
  const res = await fetch("http://127.0.0.1:48192/speak", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
  });
  if (!res.ok) throw Error("Local speech unavailable");
  const data = Buffer.from(await res.arrayBuffer());
  if (!data.length || data.length % 2) throw Error("Invalid audio");
  return data;
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session) return new Response(null, { status: 401 });
  const data = await request.json().catch(() => null);
  if (typeof data?.text !== "string" || !data.text.trim() || data.text.length > 1200)
    return new Response(null, { status: 400 });
  const connection = await readConnection(session.user);
  const own = connection?.speech && connection.provider === "groq";
  const { apiKey: key, baseUrl } = own
    ? { apiKey: connection.key, baseUrl: "https://api.groq.com/openai/v1" }
    : groqConfig();
  const trial=connection?undefined:localTrial(session.user.id);
  const local = own ? undefined : process.env.PRACTICE_LOCAL_SPEECH;
  if (data.language !== "en" || (!key && local !== "prefer" && local !== "fallback"))
    return new Response(null, { status: 503 });
  if (await reserveUsage(session.user.id, own ? "api" : "tts", Math.ceil(data.text.length / 200)))
    return new Response(null, { status: 429 });
  try {
    const text = speechText(data.text);
    const cloud = async () => {
      if (!key) throw Error("Missing voice provider");
      return synthesizeInterviewSpeech(
        text,
        trial?.base??baseUrl,
        trial?.key??key,
        request.signal,
      );
    };
    const audio =
      local === "prefer"
        ? await localSpeech(text, request.signal).catch(() => cloud())
        : await cloud().catch((err) => {
            if (local !== "fallback" || request.signal.aborted) throw err;
            return localSpeech(text, request.signal);
          });
    const wav = Buffer.alloc(44);
    wav.write("RIFF");
    wav.writeUInt32LE(audio.length + 36, 4);
    wav.write("WAVEfmt ", 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(24000, 24);
    wav.writeUInt32LE(48000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write("data", 36);
    wav.writeUInt32LE(audio.length, 40);
    return new Response(new Uint8Array(Buffer.concat([wav, audio])), {
      headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 503 });
  }
}
