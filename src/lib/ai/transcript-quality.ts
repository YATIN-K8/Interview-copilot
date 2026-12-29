// Prefer review to scoring obvious recognition debris. A brief, meaningful
// answer (including a number, product name, yes/no or "I don't know") is valid.
export function unreliableTranscript(answer: string) {
  const line = answer.trim();
  return !/[\p{L}\p{N}]/u.test(line) ||
    /^\[(?:inaudible|unintelligible|silence|noise)\][.!]?$/i.test(line) ||
    (line.length <= 80 && line.split(/[,.! ]+/).filter(Boolean).every(w => /^(uh+|um+|erm+|hmm+)$/i.test(w))) ||
    /^(?:out|and|the|of|to|but|with|because|so)\s*[,.!?…]*$/i.test(line) ||
    /(?:^|\s)([a-z]{1,30}(?: [a-z]{1,30}){1,4})[,.]? \1[,.]? \1(?:[,. ]|$)/i.test(line);
}

export function needsAudioReview(turns: {role:string;content:string}[], index: number) {
  const next = turns[index+2];
  return unreliableTranscript(turns[index].content) || Boolean(
    unfinishedSpeech(turns[index].content) && turns[index+1]?.role.toLowerCase() === "assistant" &&
    next?.role.toLowerCase() === "user" && unreliableTranscript(next.content));
}

export function unfinishedSpeech(text: string) {
  return /[,;:…–—-]$|\b(?:and|but|because|including|for example|such as|and then|the|with|of|to)$/i.test(text.trim());
}
