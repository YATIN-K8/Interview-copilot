import { percentageConflict } from "./arithmetic";
import { needsAudioReview } from "./transcript-quality";
import { z } from "zod";
import { verifyInterviewQuotes } from "./interview-evidence";
import { unscoredCriteria } from "../session-score";
import type { AssessmentCriterion } from "./types";

const text = z.string().trim().min(1);
const list = z.union([z.array(text),text.transform(s=>[s])]).nullish().transform(v=>v??[]);
const score = z.number().int().min(1).max(10);
const turnId = z.number().int().positive();
const evidence = z.object({ score, answerTurn: turnId });
const report = z.object({
  summary:text, themes:list, notableQuotes:list, keyInsights:list,
  sentiment:z.object({overall:z.enum(["positive","neutral","negative"]),details:text}).nullish(),
  criteriaEvaluations:z.array(evidence.extend({name:text, reasoning:text})).nullish(),
  questionEvaluations:z.array(evidence.extend({
    coverage:z.enum(["missing","partial","direct"]).optional(),
    supportingExcerpt:z.string().optional(),
    questionTurn:turnId, evaluation:text, highlights:list, improvements:list,
  })).nullish(),
  researchFindings:z.array(z.object({
    question:text,summary:text,dataPoints:list,
    keyTopics:z.array(z.object({topic:text,details:text})).default([]),
  })).nullish(),
  toneAnalysis:z.object({
    overall:text,details:text,segments:z.array(z.object({question:text,tone:text,confidence:text,notes:text})).default([]),
  }).nullish(),
});

type Turn = {role:string;content:string};
function normalized(s:string){return s.normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim()}

// Compare complete tokens. Ignore typographic punctuation, but retain numeric
// signs, decimals, percentages and word order so a changed claim cannot match.
function citationTokens(value:string) {
  return normalized(value).replace(/(?<=\d),(?=\d{3}\b)/g,"")
    .match(/[+-]?\d+(?:\.\d+)?%?|[\p{L}]+|[$£€₹]/gu)?.join(" ") ?? "";
}
function citedIn(answer:string,quote:string) {
  const tokens=citationTokens(quote);
  return !!tokens && (" "+citationTokens(answer)+" ").includes(" "+tokens+" ");
}

export function scoreablePrompt(question: string) {
  return !!question.trim() && !/how are you (doing )?today\?|that concludes the interview|^we.re nearly out of time|^(?:good to hear|thanks for sharing)\. could you tell me a little about yourself\?$/i.test(question.trim());
}

export function validateReport(raw:unknown,turns:Turn[],criteria?:AssessmentCriterion[]|null) {
  // Providers may explicitly mark an unassessed item with a null score.
  const data=z.object({criteriaEvaluations:z.unknown().optional(),questionEvaluations:z.unknown().optional()}).passthrough().parse(raw);
  const scored=(v:unknown)=>Array.isArray(v)?v.filter(item=>item?.score!==null && !(item?.score===0 && item?.answerTurn===0)):v;
  const parsed=report.parse({...data,criteriaEvaluations:scored(data.criteriaEvaluations),questionEvaluations:scored(data.questionEvaluations)});
  const answers=new Map<number,{questionTurn:number;question:string;content:string}>();
  let questionTurn=0;
  turns.forEach((t,index)=>{
    if(t.role.toLowerCase()==="assistant")questionTurn=index+1;
    if(!questionTurn||t.role.toLowerCase()!=="user"||!t.content.trim())return;
    const question=turns[questionTurn-1].content.trim();
    if(!scoreablePrompt(question))return;
    answers.set(index+1,{questionTurn,question,content:t.content});
  });
  const checks=new Map<number,string>();
  for(const [i,a] of answers){
    if (needsAudioReview(turns, i-1)) {
      checks.set(i, "Turn "+i+" may contain incomplete speech. Review the transcript before assessing this answer. It was excluded from automatic scoring.");
      continue;
    }
    const conflict=percentageConflict(a.content);
    if(!conflict)continue;
    const {rate,base,claim,expected}=conflict;
    checks.set(i, "Verify turn "+i+" against the audio and later corrections. "+rate+"% of "+base+" is "+expected+", while the transcript says "+claim+". This turn was excluded from automatic scoring.");
  }
  const seen=new Set<string>();
  const questionEvaluations=parsed.questionEvaluations?.flatMap(q=>{
    const answer=answers.get(q.answerTurn);
    if(!answer||checks.has(q.answerTurn)||answer.questionTurn!==q.questionTurn||seen.has(normalized(answer.question)))return [];
    seen.add(normalized(answer.question));
    let ceiling = q.coverage === "missing" ? 2 : q.coverage === "partial" ? 5 : 10;
    let evaluation = q.evaluation;
    const improvements = [...q.improvements];
    const hypothetical = /\b(?:i['’]d|we['’]d|i would|we would|assume|hypothetically)\b/i.test(answer.content);
    const asksForMeasuredResult = /\b(?:did you|have you|were used|was used)\b/i.test(answer.question) &&
      /\b(?:validat\w*|verif\w*|measur\w*|confirm\w*|prov(?:e|en)|demonstrat\w*)\b/i.test(answer.question);
    const observed = /\b(?:measured|compared|verified|observed|tracked|validated|confirmed|fell|dropped|reduced|saved|increased|decreased|went from|actuals?|invoices?|bills?)\b/i.test(answer.content);
    if (q.supportingExcerpt !== undefined && !citedIn(answer.content,q.supportingExcerpt)) {
      ceiling = Math.min(ceiling,5);
      evaluation = "The cited evidence could not be verified in this response. Review the transcript before relying on this rating.";
    }
    if (asksForMeasuredResult && hypothetical && !observed) {
      ceiling = Math.min(ceiling,5);
      evaluation = "The answer proposed an approach but did not establish how the claimed outcome was verified in practice.";
      improvements.push("Give the observed result, comparison baseline and measurement method.");
    }
    // A cost model estimates capacity. Validating savings also needs a comparator.
    const savingsCheck = /\b(?:validat\w*|verif\w*|measur\w*|confirm\w*|demonstrat\w*)\b/i.test(answer.question)
      && /\b(?:savings?|cost reductions?|reduc\w+ costs?)\b/i.test(answer.question);
    const comparator = /\b(?:baseline|compar\w*|before|after|versus|vs|against|control|previous|prior|historical|original|difference|delta|relative|pre[- ]?change|old|from .{1,40} to)\b/i.test(answer.content);
    if (savingsCheck && !comparator && /\b(?:capacity|utili[sz]ation|sizing|headroom|throughput|workers?|gpus?)\b/i.test(answer.content)) {
      ceiling = Math.min(ceiling,5);
      evaluation = "The response described resource needs but did not specify a comparison to verify savings.";
      improvements.push("Compare costs at equivalent workload and service levels against a baseline.");
    }
    // A relative change alone does not establish the amount requested.
    const amountRequested = /\b(?:budget (?:size|amount)|(?:size|amount) of .{0,50}budget|how (?:large|big) .{0,50}budget|what was (?:your|the) (?:\w+ ){0,3}budget(?=[?,.]|$))/i.test(answer.question);
    const relativeOnly = /%|\bpercent\b/i.test(answer.content) &&
      !/[$€£₹¥]|\b(?:million|billion|thousand|lakh|crore|dollars?|euros?|rupees?|usd|eur|inr|gbp)\b|\d\s*[kmb]\b|\d{4}|\d,\d{3}/i.test(answer.content);
    if (amountRequested && relativeOnly) {
      ceiling = Math.min(ceiling, /\band\b/i.test(answer.question) ? 5 : 2);
      evaluation = "The answer described relative changes without establishing the requested budget amount.";
      improvements.push("State the budget amount or range, currency and time period.");
    }
    // Reject a contradictory conversion in the evaluator's explanation.
    const conversion = /(\d+(?:\.\d+)?)\s*[×x]\s*\(\s*[≈~]?\s*(\d+(?:\.\d+)?)\s*%\s+increase/i.exec(evaluation);
    if (conversion) {
      const increase = Math.round((Number(conversion[1])-1)*1000)/10;
      if (Math.abs(increase-Number(conversion[2])) > 1) {
        evaluation = "The multiplier "+conversion[1]+"× represents a "+increase+"% increase. Review the assumptions against the original question.";
      }
    }
    return [{...q,evaluation,improvements,score:Math.min(q.score,ceiling),question:answer.question,evidence:answer.content}];
  });
  const rated=new Set<string>();
  const criteriaEvaluations=parsed.criteriaEvaluations?.flatMap(c=>{
    const key=normalized(c.name);
    const answer=answers.get(c.answerTurn);
    if(!answer||checks.has(c.answerTurn)||rated.has(key)||!criteria?.some(v=>normalized(v.name)===key))return [];
    rated.add(key);
    return [{...c,evidence:answer.content}];
  });
  if(!checks.size && ((parsed.questionEvaluations?.length&&!questionEvaluations?.length)||
     (parsed.criteriaEvaluations?.length&&!criteriaEvaluations?.length)))throw Error("No verifiable assessment evidence");
  const {summary,themes,sentiment,...fields}=parsed;
  if (fields.toneAnalysis) {
    fields.toneAnalysis.segments = fields.toneAnalysis.segments.filter(
      segment => seen.has(normalized(segment.question))
    );
  }
  const insights={...fields,questionEvaluations,criteriaEvaluations,
    keyInsights:[...checks.values(),...fields.keyInsights],
    notableQuotes:verifyInterviewQuotes(parsed.notableQuotes,turns),
    unscoredCriteria:unscoredCriteria(criteria,criteriaEvaluations)};
  return {summary,themes,sentiment:sentiment??null,insights};
}


