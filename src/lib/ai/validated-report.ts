import { percentageConflict } from "./arithmetic";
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
    if(!question||/how are you (doing )?today\?|that concludes the interview/i.test(question))return;
    answers.set(index+1,{questionTurn,question,content:t.content});
  });
  const checks=new Map<number,string>();
  for(const [i,a] of answers){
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
    return [{...q,question:answer.question,evidence:answer.content}];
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
  const insights={...fields,questionEvaluations,criteriaEvaluations,
    keyInsights:[...checks.values(),...fields.keyInsights],
    notableQuotes:verifyInterviewQuotes(parsed.notableQuotes,turns),
    unscoredCriteria:unscoredCriteria(criteria,criteriaEvaluations)};
  return {summary,themes,sentiment:sentiment??null,insights};
}


