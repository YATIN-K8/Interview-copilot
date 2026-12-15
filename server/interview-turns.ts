const signOff = /\b(?:concludes? (?:our|the|this) interview|end (?:our|the|this) interview|thanks? for (?:your|taking the) time|thank you for your time|we(?:'ll| will) (?:be in touch|review|reach out)|goodbye|that(?:'s| is) all|interview is (?:over|complete))\b/i;
const leadingPraise = /^(?:correct|exactly|absolutely|perfect|excellent|that(?:'s| is) (?:right|correct)|you(?:'re| are) (?:right|correct))\b/i;
function terms(s:string) {
  return new Set(s.toLowerCase().match(/[\p{L}\d]+/gu)?.filter(x=>!["what","how","would","you","your","the","do","is","a","to","and","can","could","will","for","in","of"].includes(x)));
}
export function repeatedProbe(text:string,previous:string[]){
  const a=terms(text);
  return previous.some(p=>{
    const b=terms(p);
    if(!a.size||!b.size)return text.trim().toLowerCase()===p.trim().toLowerCase();
    const same=[...a].filter(x=>b.has(x)).length;
    return same===a.size&&same===b.size || same>=4&&same/Math.max(a.size,b.size)>=0.72;
  });
}
export function safeProbe(text:string,previous:string[],repeat:boolean){
  return !!text.trim() && !signOff.test(text) && !leadingPraise.test(text) &&
    (repeat || (/[?？]/.test(text) && !repeatedProbe(text,previous)));
}
export function glossary(question:string,context:string){
  const tokens=(question+" "+context).match(/\b(?:[A-Z][A-Z0-9]{1,9}|[A-Za-z]+[+#.][A-Za-z0-9+#]+|[A-Z][a-z]+[A-Z][a-zA-Z]*|p\d{2,3}|[A-Za-z]+(?:-[A-Za-z]+)+)\b/g);
  return [...new Set(tokens)].slice(0,24).join(", ").slice(0,240);
}
