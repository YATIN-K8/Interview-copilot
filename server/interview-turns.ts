const signOff = /\b(?:concludes? (?:our|the|this) interview|end (?:our|the|this) interview|thanks? for (?:your|taking the) time|thank you for your time|we(?:'ll| will) (?:be in touch|review|reach out)|goodbye|that(?:'s| is) all|interview is (?:over|complete))\b/i;
const leadingPraise = /^(?:correct|exactly|absolutely|perfect|excellent|that(?:'s| is) (?:right|correct)|you(?:'re| are) (?:right|correct))\b/i;
function terms(s:string) {
  return new Set(s.toLowerCase().match(/[\p{L}\d]+/gu)?.filter(x=>!["what","how","would","you","your","the","do","is","a","to","and","can","could","will","for","in","of"].includes(x)));
}
export function isIntroduction(text: string) {
  return /\b(?:introduce yourself|tell (?:me|us) (?:a (?:little|bit) )?about yourself|walk (?:me|us) through your (?:background|career(?: journey| path| progression)?|professional journey|work history|resume)|brief overview of your (?:most recent role|background|career))\b/i.test(text);
}

export function redundantTotalCheck(question:string, answer:string) {
  if (!/\b(?:sum|add up|total|reconcile)\b/i.test(question) ||
      !/100\s*(?:%|percent)|percentages/i.test(question)) return false;
  if (!/\b(?:split|allocated|allocation|budget|remaining|breakdown)\b/i.test(answer)) return false;
  const shares = [...answer.matchAll(/([+-]?\d+(?:\.\d+)?)\s*(?:%|percent\b)/gi)].map(m=>Number(m[1]));
  return shares.length>=2 && shares.every(n=>n>0&&n<100) &&
    Math.abs(shares.reduce((a,b)=>a+b,0)-100)<1e-6;
}

// A short probe can duplicate a longer planned question with a preamble.
// Require the same opening action and object as well as substantial overlap.
function questionFocus(text: string) {
  const question = text.trim().split(/[.!]\s+/).at(-1) ?? "";
  return [...terms(question)].slice(0, 2).join(" ");
}

function architectureOverview(text: string) {
  return /\barchitectur(?:e|al) (?:choices|decisions|design)\b/i.test(text);
}

export function repeatedProbe(text:string,previous:string[]){
  const a=terms(text);
  return previous.some(p=>{
    if (isIntroduction(text) && isIntroduction(p)) return true;
    const b=terms(p);
    if(!a.size||!b.size)return text.trim().toLowerCase()===p.trim().toLowerCase();
    const same=[...a].filter(x=>b.has(x)).length;
    const verification = /\b(?:test|verify|validate|check)\b/i;
    if (same >= 4 && same >= Math.min(a.size,b.size)-1 &&
        verification.test(text) && verification.test(p) &&
        !/\b(?:instead|without|except|versus|vs)\b/i.test(text+" "+p)) return true;
    if (same >= 6 && same >= Math.min(a.size, b.size) - 1 && questionFocus(text) === questionFocus(p)) return true;
    if (architectureOverview(text) && architectureOverview(p) && same >= 5) return true;
    return same===a.size&&same===b.size || same>=4&&same/Math.max(a.size,b.size)>=0.72;
  });
}

export function enoughTimeForQuestion(ms: number, text: string, localSpeech = false) {
  // Leave room for playback, a 35-second answer and final transcription.
  // Local synthesis took up to 40 seconds before playback on the test device.
  return ms >= 43000 + (localSpeech ? 45000 : 0) + Math.ceil(text.trim().split(/\s+/).length * 450);
}
export function safeProbe(text:string,previous:string[],repeat:boolean){
  return !!text.trim() && !signOff.test(text) && !leadingPraise.test(text) &&
    (repeat || (/[?？]/.test(text) && !repeatedProbe(text,previous)));
}
export function glossary(question:string,context:string){
  const tokens=(question+" "+context).match(/\b(?:[A-Z][A-Z0-9]{1,9}|[A-Za-z]+[+#.][A-Za-z0-9+#]+|[A-Z][a-z]+[A-Z][a-zA-Z]*|p\d{2,3}|[A-Za-z]+(?:-[A-Za-z]+)+)\b/g);
  return [...new Set(tokens)].slice(0,24).join(", ").slice(0,240);
}

// Keep generated latency targets tied to what was actually said or asked.
// For a new target ask an open question instead of putting words in someone's mouth.
export function unsupportedLatency(probe: string, conversation: string[]) {
  const values = (s: string) => [...s.matchAll(/\b(\d+(?:\.\d+)?)\s*(ms|milliseconds?|seconds?|sec|s)\b/gi)]
    .map(([, n, unit]) => Number(n) * (/^m/i.test(unit) ? 1 : 1000));
  const requested = values(probe);
  if (!requested.length) return false;
  const known = new Set(conversation.flatMap(values));
  return requested.some(n => !known.has(n));
}
