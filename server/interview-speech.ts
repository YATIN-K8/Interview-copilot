function audioPayload(wav: Buffer) {
  if (wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE")
    throw new Error("Speech service returned invalid WAV audio");
  let supported = false;
  for (let offset = 12; offset + 8 <= wav.length;) {
    const type = wav.toString("ascii", offset, offset + 4);
    const declaredSize = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    // Streamed WAV files may leave the final data chunk length unspecified.
    const size = type === "data" && declaredSize === 0xffffffff
      ? wav.length - start
      : declaredSize;
    if (start + size > wav.length) break;
    if (type === "fmt " && size >= 16) {
      supported = wav.readUInt16LE(start) === 1 && wav.readUInt16LE(start + 2) === 1
        && wav.readUInt32LE(start + 4) === 24000 && wav.readUInt16LE(start + 14) === 16;
    }
    if (type === "data" && supported && size > 0 && size % 2 === 0)
      return wav.subarray(start, start + size);
    offset = start + size + (size % 2);
  }
  throw new Error("Speech service returned unsupported audio");
}

export function speechParts(text: string) {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > 200) {
    const prefix = rest.slice(0, 200);
    const boundary = Math.max(prefix.lastIndexOf(". "), prefix.lastIndexOf("? "), prefix.lastIndexOf("! "));
    const space = prefix.lastIndexOf(" ");
    const end = boundary >= 0 ? boundary + 1 : space > 0 ? space : 199;
    parts.push(rest.slice(0, end));
    rest = rest.slice(end).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}

export class SpeechLimited extends Error {
  readonly retryAt: number;

  constructor(message: string, retryAfter?: string | null, now = Date.now()) {
    super(message);
    const value = retryAfter?.trim() ?? "";
    const until = /^\d+(?:\.\d+)?$/.test(value)
      ? now + Math.ceil(Number(value) * 1000)
      : Date.parse(value);
    this.retryAt = Number.isFinite(until) && until > now ? until : now + 60_000;
  }
}

export async function synthesizeInterviewSpeech(text: string, baseUrl: string, apiKey: string, signal: AbortSignal) {
  const chunks: Buffer[] = [];
  for (const input of speechParts(text)) {
    const response = await fetch(baseUrl + "/audio/speech", {
      method: "POST", redirect: "error", cache: "no-store",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "canopylabs/orpheus-v1-english", voice: process.env.GROQ_TTS_VOICE || "hannah", input, response_format: "wav" }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]),
    });
    if (response.status === 429) throw new SpeechLimited("Speech quota reached", response.headers.get("retry-after"));
    if (!response.ok) throw new Error("Speech service returned HTTP " + response.status);
    chunks.push(audioPayload(Buffer.from(await response.arrayBuffer())));
  }
  return Buffer.concat(chunks);
}
