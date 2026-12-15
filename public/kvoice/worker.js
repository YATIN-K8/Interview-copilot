import { KokoroTTS, env } from "./kokoro.web.js";
env.wasmPaths = new URL("./",self.location.href).href;
// Keep all inference assets on our origin, including the built-in voice lookup.
const fetchAsset = self.fetch.bind(self);
const root = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/";
self.fetch = (input, options) => {
  const url = new URL(typeof input === "string" ? input : input.url || input, self.location.href);
  if (url.href.startsWith(root)) return fetchAsset(new URL(url.href.slice(root.length),self.location.href),{...options,credentials:"omit"});
  if(url.origin !== self.location.origin) throw Error("External asset blocked");
  return fetchAsset(input,options);
};
const common = new Set([
  "Hi there! I'm Tiya, your AI interviewer. How are you doing today?",
  "Good to hear. Could you tell me a little about yourself?",
  "Thanks for sharing. Could you tell me a little about yourself?",
  "Thank you for your time. That concludes the interview."
]);
const cache = new Map();
let model;
async function speak(text) {
  if(cache.has(text)) return cache.get(text);
  const result = await model.generate(text,{voice:"af_heart"});
  const pcm = Int16Array.from(result.audio,x=>Math.round(Math.min(1,Math.max(-1,x))*32767));
  if(!pcm.length || !pcm.some(x=>Math.abs(x)>100)) throw Error("Silent audio");
  if(common.has(text)) cache.set(text,pcm);
  return pcm;
}
let queue = Promise.resolve();
self.onmessage = ({data:{id,text,stream}}) => {
  queue = queue.then(async()=>{
    model ??= await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX",{dtype:"q8",device:"wasm"});
    if(!text){ self.postMessage({id}); return; }
    const parts=[];
    let rest=text.trim();
    while(rest.length>0){
      const boundary = stream && !common.has(rest) && rest.length > 110 && rest.length <= 200
        ? rest.slice(0, 155).match(/^.{35,}?[.!?;,:]\s/)?.[0].length : undefined;
      const space = rest.lastIndexOf(" ",200);
      const split = boundary ?? (rest.length<=200 ? rest.length : space>80 ? space : 200);
      const start = performance.now();
      const piece = await speak(rest.slice(0,split).trimEnd());
      const elapsedMs = performance.now() - start;
      rest=rest.slice(split).trimStart();
      // Only start early when the remaining text can plausibly render during playback.
      const remainingMs = elapsedMs * Math.max(1, rest.length / split);
      const audioMs = piece.length / 24;
      if (boundary && rest && !parts.length && remainingMs * 2 + 150 < audioMs) {
        const copy = piece.slice().buffer;
        self.postMessage({id,pcm:copy,partial:true},[copy]);
      } else parts.push(piece);
    }
    const pcm=new Int16Array(parts.reduce((n,x)=>n+x.length,0));
    let offset=0;
    for(const p of parts){pcm.set(p,offset);offset+=p.length;}
    self.postMessage({id,pcm:pcm.buffer},[pcm.buffer]);
  }).catch(()=>self.postMessage({id,error:true}));
};
