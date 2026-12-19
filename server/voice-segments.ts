// 16 kHz mono PCM16. Keep each request inside a single Whisper window.
const second = 32000;

// Conservative English-only sanity check. Count active 20 ms windows rather
// than wall time so pauses and short, deliberate replies are not penalized.
export function sparseSpeech(audio: Buffer, text: string) {
  let voicedMs = 0;
  for (let i = 0; i + 640 <= audio.length; i += 640) {
    let energy = 0;
    for (let j = i; j < i + 640; j += 2) energy += audio.readInt16LE(j) ** 2;
    if (energy >= 320 * 225 ** 2) voicedMs += 20;
  }
  const words = text.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  return voicedMs >= 4000 && (words.length < voicedMs / 1100 ||
    (words.length >= 6 && new Set(words).size < words.length / 3));
}

export async function verifySpeech(audio: Buffer, first: string, retry: () => Promise<string>) {
  if (!sparseSpeech(audio, first)) return first;
  const secondPass = await retry();
  if (sparseSpeech(audio, secondPass)) throw Error("Incomplete speech transcription");
  return secondPass;
}
export function speechSegments(audio: Buffer, early = false) {
  const parts: Buffer[] = [];
  let start = 0;
  while (audio.length - start > (early ? 12 : 24) * second) {
    // Cut through the quietest 80 ms near the target, without dropping samples.
    const target = start + (early ? 8.5 : 16) * second;
    let cut = target, best = Infinity;
    for (let mid = target - 3 * second; mid <= target + 3 * second; mid += 320) {
      let energy = 0;
      for (let i = mid - 1280; i < mid + 1280; i += 2) energy += audio.readInt16LE(i) ** 2;
      const cost = energy * (1 + Math.abs(mid - target) / second);
      if (cost < best || (cost === best && Math.abs(mid-target) < Math.abs(cut-target))) {
        best = cost;
        cut = mid;
      }
    }
    parts.push(audio.subarray(start, cut));
    start = cut;
  }
  parts.push(audio.subarray(start));
  return parts;
}

// Retry only transient transport failures on the same provider. In particular,
// do not retry quota errors, invalid credentials, or cancelled interviews.
export async function recognizeWithRetry(recognize: () => Promise<string>, signal: AbortSignal) {
  try {
    return await recognize();
  } catch (err) {
    if (signal.aborted || !(err instanceof Error) ||
        !(err.name === "TimeoutError" || err.message === "fetch failed" ||
          /^Transcription service returned HTTP 5\d\d$/.test(err.message))) throw err;
    return recognize();
  }
}

// Start recognizing complete segments while the candidate is still talking.
// Keep one request in flight. A failed prefix invalidates the entire turn.
export class SpeechTurn {
  private pending: Promise<string>[] = [];
  private consumed = 0;
  private inFlight = false;

  constructor(private recognize: (part: Buffer) => Promise<string>,
    private onPrefix?: (text: string) => void,
    private onUpdate?: (text: string) => void) {}

  push(chunks: Buffer[], bytes: number) {
    if (this.inFlight || bytes - this.consumed <= (this.onPrefix ? 12 : 24) * second) return;
    const [first] = speechSegments(Buffer.concat(chunks, bytes).subarray(this.consumed), !!this.onPrefix);
    this.consumed += first.length;
    this.inFlight = true;
    const part = transcribeAnswer(first, this.recognize)
      .catch(() => "")
      .finally(() => { this.inFlight = false; });
    if (!this.pending.length && this.onPrefix) void part.then(text => {
      if (text) this.onPrefix?.(text);
    }).catch(() => {});
    this.pending.push(part);
    if (this.pending.length === 2 && this.onUpdate) {
      void Promise.all(this.pending).then(lines => {
        if (lines.every(Boolean)) this.onUpdate?.(lines.join(" "));
      }).catch(() => {});
    }
  }

  async finish(audio: Buffer) {
    if (!this.pending.length) return transcribeAnswer(audio, this.recognize);
    const lines = await Promise.all([...this.pending, transcribeAnswer(audio.subarray(this.consumed), this.recognize)]);
    if (lines.some(line => !line)) throw Error("Incomplete speech transcription");
    return lines.join(" ");
  }
}

export async function transcribeAnswer(audio: Buffer, recognize: (part: Buffer) => Promise<string>) {
  const parts = speechSegments(audio);
  const lines: string[] = [];
  // Bound concurrency and never publish a partial answer if a chunk fails.
  for (let i = 0; i < parts.length; i += 2) {
    const results = await Promise.all(parts.slice(i, i+2).map(part => recognize(part)));
    for (const line of results) {
      const text = line.trim();
      if (!text || /^(thank you for watching|subscribe)[.!]?$/i.test(text)) {
        if (parts.length === 1) return "";
        throw Error("Incomplete speech transcription");
      }
      lines.push(text);
    }
  }
  return lines.join(" ");
}
