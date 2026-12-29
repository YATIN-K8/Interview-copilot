// Keep phonemization and CPU inference off the websocket event loop.
const { KokoroTTS } = require("kokoro-js");
const os = require("node:os");
const { StyleTextToSpeech2Model, AutoTokenizer } = require("@huggingface/transformers");
const path = "./public/kvoice";
const model = Promise.all([
  StyleTextToSpeech2Model.from_pretrained(path, { dtype: "q8", device: "cpu",
    session_options: { intraOpNumThreads: Math.min(8, os.availableParallelism()), interOpNumThreads: 1 } }),
  AutoTokenizer.from_pretrained(path),
]).then(([network, tokenizer]) => new KokoroTTS(network, tokenizer));
process.on("disconnect", () => process.exit(0));
process.on("message", async text => {
  try {
    const voice = await model;
    const chunks = [];
    // Keep each phonemizer input bounded and never return a partial question.
    while (text.length) {
      let end = text.length;
      if (end > 200) {
        const sentence = [...text.slice(0, 200).matchAll(/[.!?;]\s+/g)].at(-1);
        const space = text.lastIndexOf(" ", 200);
        end = sentence && sentence.index > 55 ? sentence.index + 1 : space > 55 ? space : 200;
      }
      const result = await voice.generate(text.slice(0, end).trim(), { voice: "af_heart" });
      const pcm = Int16Array.from(result.audio, x => Math.round(Math.min(1, Math.max(-1, x)) * 32767));
      if (!pcm.some(x => Math.abs(x) > 100)) return process.send(null);
      chunks.push(Buffer.from(pcm.buffer));
      text = text.slice(end).trimStart();
    }
    process.send(chunks.length ? Buffer.concat(chunks) : null);
  } catch {
    process.exit(1);
  }
});
