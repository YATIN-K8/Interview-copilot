/** Only unambiguous percentage equalities. A contradiction warrants review, never an automatic penalty. */
export function percentageConflict(text: string) {
  const number = String.raw`(\d{1,12}(?:\.\d{1,6})?)`;
  const percent = number + String.raw`\s*(?:%|percent)\s+of\s+(?:the\s+)?(?:nominal\s+)?` + number;
  const forward = new RegExp(percent + String.raw`\s*(?:=|equals|is)\s*` + number + String.raw`(?![\d.%]|\s*%)`, "i");
  const reverse = new RegExp(number + String.raw`(?:\s+(?:requests|decisions|per|second|worker|gpu|rps|units)){0,7},?\s+(?:which\s+)?(?:is|equals)\s+` + percent,"i");
  const source = text.replace(/(?<=\d),(?=\d{3}\b)/g,"");
  const a=forward.exec(source), b=reverse.exec(source);
  if(!a&&!b)return;
  const [rate,base,claim]=a?a.slice(1).map(Number):[Number(b![2]),Number(b![3]),Number(b![1])];
  const expected=base*rate/100;
  if(Math.abs(claim-expected)<=Math.max(0.5, Math.abs(expected)*0.005))return;
  return {rate,base,claim,expected:Number(expected.toFixed(6))};
}
