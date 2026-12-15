// Optional local English TTS for Practice. Run npm ci and npm start here,
// then set PRACTICE_LOCAL_SPEECH=prefer (or fallback) in .env.local.
import http from "node:http";
import { KokoroTTS } from "kokoro-js";

const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
  dtype: "q8",
  device: "cpu",
});
let busy = false;
http
  .createServer(async (req, res) => {
    if (
      req.method !== "POST" ||
      req.url !== "/speak" ||
      req.headers.origin ||
      req.headers["content-type"] !== "application/json"
    ) {
      res.writeHead(403).end();
      return;
    }
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        body += part;
        if (body.length > 6000) throw Error();
      }
      const { text, voice } = JSON.parse(body);
      if (typeof text !== "string" || !text.trim() || text.length > 1600) throw Error();
      if (busy) {
        res.writeHead(503).end();
        return;
      }
      busy = true;
      try {
        const buffers = [];
        const parts = text.match(/.{1,220}(?:\s+|$)|.{1,220}/gs);
        for (const part of parts) {
          const sound = await tts.generate(part.trim(), {
            voice: voice === "male" ? "am_michael" : "af_heart",
            speed: 1,
          });
          if (sound.sampling_rate !== 24000) throw Error();
          const pcm = Int16Array.from(sound.audio, (v) =>
            Math.round(Math.max(-1, Math.min(1, v)) * 32767),
          );
          buffers.push(Buffer.from(pcm.buffer));
        }
        res
          .writeHead(200, { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" })
          .end(Buffer.concat(buffers));
      } finally {
        busy = false;
      }
    } catch {
      res.writeHead(400).end();
    }
  })
  .listen(48192, "127.0.0.1", () => console.log("Local practice voices ready"));
