/**
 * InteractionManager — Phase 2 implementation.
 *
 * Centralizes all modality logic so ChatContainer stays thin:
 *   - STT: audioBlob → text (via /api/interviewer/transcribe)
 *   - TTS: text → audioUrl (via /api/training/speech/tts)
 *
 * Phase 3 will extend this with avatar directives without touching the call sites.
 */

export type { UserInput, AIOutput, SessionState, InteractionManager } from './types';

export interface STTOptions {
  sessionId: string;
  language: 'en';
}

export interface TTSOptions {
  language: 'en';
  speed?: number;
  playLocalClip?: (url: string) => Promise<boolean>;
}

/**
 * Transcribe an audio blob to text via the STT API route.
 * Returns null if the provider is unavailable (caller should fallback to text mode).
 */
export async function transcribeAudio(
  blob: Blob,
  options: STTOptions,
): Promise<string | null> {
  try {
    const formData = new FormData();
    formData.append('file', blob);
    formData.append('language', options.language);
    formData.append('sessionId', options.sessionId);

    const res = await fetch('/api/interviewer/transcribe', { method: 'POST', body: formData });
    const data = await res.json();

    if (!res.ok || data.error === 'stt_unavailable') return null;
    return data.text ?? null;
  } catch {
    return null;
  }
}

// Kokoro produces mono, 24 kHz signed PCM. Reuse the practice audio element
// so playback, microphone handoff and cleanup behave exactly as for cloud TTS.
async function localQuestion(text: string) {
  const { localSpeech } = await import("@/lib/voice/local-speech");
  const { speechText } = await import("../conversation");
  const input = speechText(text);
  // Retry transient model/cache failures only, before any audio has played.
  const pcm = await localSpeech(input).catch(async () => {
    await new Promise(resolve => setTimeout(resolve, 350));
    return localSpeech(input);
  });
  return pcmUrl(pcm);
}

// Keep a single model busy. Start the next sentence during playback, never
// restart a whole long prompt if one sentence hits a worker deadline.
async function localPrompt(text: string, play: NonNullable<TTSOptions["playLocalClip"]>) {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > 75) {
    const prefix = rest.slice(0, 75);
    const breaks = [...prefix.matchAll(/[.!?,;:]\s/g)];
    const stop = breaks.at(-1)?.index;
    const at = stop != null && stop >= 28 ? stop + 1 : prefix.lastIndexOf(" ");
    if (at <= 0) break;
    parts.push(rest.slice(0, at));
    rest = rest.slice(at).trimStart();
  }
  parts.push(rest);
  let current = await localQuestion(parts[0]);
  for (const part of parts.slice(1)) {
    if (!current) return null;
    const next = localQuestion(part).catch(() => null);
    const ok = await play(current);
    current = await next;
    if (!ok) {
      if (current) URL.revokeObjectURL(current);
      return null;
    }
  }
  return current;
}

async function practiceClip(name: string) {
  if (!["technical","system_design","mixed","behavioral","closing"].includes(name)) return null;
  try {
    const res = await fetch("/kvoice/practice-" + name + ".pcm", { cache: "force-cache", signal: AbortSignal.timeout(3000) });
    if (!res.ok || res.headers.get("content-type")?.includes("text")) return null;
    return pcmUrl(await res.arrayBuffer());
  } catch { return null; }
}

function pcmUrl(pcm: ArrayBuffer) {
  if (!pcm.byteLength || pcm.byteLength % 2) return null;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  view.setUint32(0, 0x52494646); // RIFF
  view.setUint32(4, pcm.byteLength + 36, true);
  view.setUint32(8, 0x57415645); // WAVE
  view.setUint32(12, 0x666d7420); // fmt
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 24000, true);
  view.setUint32(28, 48000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(36, 0x64617461); // data
  view.setUint32(40, pcm.byteLength, true);
  return URL.createObjectURL(new Blob([header, pcm], { type: "audio/wav" }));
}

export async function synthesizeAudio(
  text: string,
  options: TTSOptions,
): Promise<string | null> {
  try {
    const res = await fetch('/api/training/speech/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language: options.language, speed: options.speed ?? 1 }),
    });

    // Never bypass access denials or the user's usage limits.
    if (res.status === 503 && options.language === "en") {
      const intro = text.match(/^Hi, I'm Tiya\. Let's work through a (technical|system design|behavioral|mixed) problem together\. /);
      if (intro && options.playLocalClip) {
        const clip = await practiceClip(intro[1].replace(" ", "_"));
        if (clip) {
          // Start synthesis concurrently but never overlap clips.
          const playing = options.playLocalClip(clip);
          const play = options.playLocalClip;
          const audio = await localPrompt(text.slice(intro[0].length), async next => {
            await playing;
            return play(next);
          });
          await playing;
          return audio;
        }
      }
      if (text === "Thanks for walking me through your thinking. That's everything for today. Let's take a look at your feedback.") {
        const cached = await practiceClip("closing");
        if (cached) return cached;
      }
      return options.playLocalClip ? await localPrompt(text, options.playLocalClip) : await localQuestion(text);
    }
    if (!res.ok) return null;

    const blob = await res.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
