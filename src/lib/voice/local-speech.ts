const phrases = [
  "Hi there! I'm Tiya, your AI interviewer. How are you doing today?",
  "Good to hear. Could you tell me a little about yourself?",
  "Thanks for sharing. Could you tell me a little about yourself?",
  "Thank you for your time. That concludes the interview.",
  "We're nearly out of time. You can add a final detail before the timer ends."
];
const clips = new Map<number, Promise<ArrayBuffer>>();
function clip(index:number) {
  const existing = clips.get(index);
  if (existing !== undefined) return existing;
  const pending = fetch("/kvoice/"+index+".pcm",{cache:"force-cache",signal:AbortSignal.timeout(6000)})
    .then(async r=>{
      const data=await r.arrayBuffer();
      if(!r.ok || r.headers.get("content-type")?.includes("text") || !data.byteLength || data.byteLength%2) throw Error();
      return data;
    }).catch(e=>{clips.delete(index);throw e});
  clips.set(index,pending);
  return pending;
}
let worker: Worker | undefined;
let modelReady = false;
let seq=0;
const pending=new Map<number,{chunk?:(pcm:ArrayBuffer)=>void;finish:(pcm?:ArrayBuffer)=>void;fail:()=>void}>();
function reset(){
  worker?.terminate();
  worker=undefined;
  modelReady=false;
  pending.forEach(job=>job.fail());
  pending.clear();
}
function request(text:string, chunk?:(pcm:ArrayBuffer)=>void){
  return new Promise<ArrayBuffer|undefined>((resolve,reject)=>{
    if(!worker){
      worker=new Worker("/kvoice/worker.js",{type:"module"});
      worker.onerror=reset;
      worker.onmessage=({data})=>{
        const job=pending.get(data.id);
        if(data.partial && job?.chunk) {
          try { job.chunk(data.pcm); }
          catch { pending.delete(data.id); job.fail(); }
          return;
        }
        pending.delete(data.id);
        if(data.error)job?.fail();
        else { modelReady=true; job?.finish(data.pcm); }
      };
    }
    const id=++seq;
    const timer=setTimeout(reset,90000);
    pending.set(id,{chunk,finish:pcm=>{clearTimeout(timer);resolve(pcm)},fail:()=>{clearTimeout(timer);reject(Error("Local voice unavailable"))}});
    worker.postMessage({id,text,stream:!!chunk});
  });
}
export function preloadLocalSpeech(){
  if(!worker)void request("").catch(()=>{});
  phrases.forEach((_,i)=>void clip(i).catch(()=>{}));
}

function canUseExtraWorker() {
  const device = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return (device.hardwareConcurrency ?? 0) >= 8 && (device.deviceMemory ?? 0) >= 8 && !device.connection?.saveData;
}

function splitForParallelSpeech(text: string) {
  if (text.length < 76 || text.length > 400 || !canUseExtraWorker()) return;
  const middle = text.length / 2;
  return [...text.matchAll(/[.!?;,:]\s+/g)]
    .map(match => match.index! + 1)
    .filter(i => Math.min(i, text.length - i) >= 28 && Math.max(i, text.length - i) <= 200)
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
}

// At most one extra model, only for a long prompt on a capable device.
let parallelBusy = false;
async function renderTail(text: string, signal?: AbortSignal) {
  parallelBusy = true;
  let extra: Worker | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const renderer = new Worker("/kvoice/worker.js", { type: "module" });
    extra = renderer;
    return await new Promise<ArrayBuffer | undefined>(resolve => {
      signal?.addEventListener("abort", () => resolve(undefined), { once: true });
      timeout = setTimeout(() => resolve(undefined), 90000);
      renderer.onmessage = ({ data }) => resolve(data.pcm);
      renderer.onerror = () => resolve(undefined);
      renderer.postMessage({ id: 1, text });
    });
  } catch {
    return undefined;
  } finally {
    clearTimeout(timeout);
    extra?.terminate();
    parallelBusy = false;
  }
}

// Keep only the next planned utterance in memory, scoped to this interview.
export function createSpeechPreview() {
  let pending: { text: string; result: ReturnType<typeof renderTail>; controller: AbortController } | undefined;
  function clear() {
    pending?.controller.abort();
    pending = undefined;
  }
  function prepare(text?: string) {
    if (!text || text.length > 400 || pending?.text === text || parallelBusy || !canUseExtraWorker()) return;
    clear();
    const controller = new AbortController();
    pending = { text, controller, result: renderTail(text, controller.signal) };
  }
  async function speak(text: string, chunk: (pcm: ArrayBuffer) => void) {
    const job = pending;
    if (job && job.text === text) {
      const pcm = await job.result;
      if (job.controller.signal.aborted) throw Error("Interview ended");
      if (pending === job) pending = undefined;
      if (pcm?.byteLength) return pcm;
    } else if (!phrases.includes(text)) {
      // An adaptive follow-up takes priority over a predicted question.
      clear();
      await Promise.resolve();
    }
    return localSpeech(text, chunk);
  }
  return { prepare, speak, clear };
}

export async function localSpeech(text:string, chunk?:(pcm:ArrayBuffer)=>void){
  const i=phrases.indexOf(text);
  if(i>=0){
    const data=await clip(i).catch(()=>null);
    if(data)return data;
  }
  const boundary = modelReady && !parallelBusy && splitForParallelSpeech(text);
  if (boundary) {
    const tail = text.slice(boundary).trimStart();
    const head = request(text.slice(0, boundary));
    const remainder = renderTail(tail);
    const first = await head;
    if (!first?.byteLength) throw Error("Empty speech");

    // Queue the first clause while the second worker is still synthesizing.
    // Callers that consume a single buffer still receive the entire utterance.
    // A very short head can run out long before the tail is ready.
    const streamHead = chunk && boundary >= text.length * 0.42;
    if (streamHead) chunk(first);
    const second = await remainder;
    const last = second?.byteLength ? second : await request(tail);
    if (!last?.byteLength) throw Error("Empty speech");
    if (streamHead) return last;
    const joined = new Uint8Array(first.byteLength + last.byteLength);
    joined.set(new Uint8Array(first));
    joined.set(new Uint8Array(last), first.byteLength);
    return joined.buffer;
  }
  const data=await request(text,chunk);
  if(!data?.byteLength)throw Error("Empty speech");
  return data;
}
