// Keep phonemization and CPU inference off the websocket event loop.
const { KokoroTTS } = require("kokoro-js");
const os = require("node:os");
try { os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch {}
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
    const result = await (await model).generate(text, { voice: "af_heart" });
    const pcm = Int16Array.from(result.audio, x => Math.round(Math.min(1, Math.max(-1, x)) * 32767));
    process.send(pcm.some(x => Math.abs(x) > 100) ? Buffer.from(pcm.buffer) : null);
  } catch {
    process.exit(1);
  }
});
