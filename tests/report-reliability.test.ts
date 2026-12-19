import assert from "node:assert/strict";
import { test } from "node:test";
import { validateReport } from "../src/lib/ai/validated-report";
import { reportClient } from "../src/lib/ai/report-client";
import { glossary, safeProbe } from "../server/interview-turns";

const turns = [
  { role:"ASSISTANT",content:"How did you measure it?" },
  { role:"USER",content:"We tracked each failed request." },
  { role:"ASSISTANT",content:"What changed?" },
  { role:"USER",content:"I added a queue." },
];
const item = {questionTurn:1,answerTurn:2,score:7,evaluation:"Explained monitoring",highlights:"Tracked failures"};
const summary = "Test summary";
test("citations tolerate punctuation but preserve quantities and negation",()=>{
  const rate=(quote:string)=>validateReport({summary,questionEvaluations:[{...item,score:8,coverage:"direct",supportingExcerpt:quote}]},
    [turns[0],{role:"USER",content:"In production, we did not exceed 18,000 requests per second."}]).insights.questionEvaluations![0].score;
  assert.equal(rate("In production we did not exceed 18000 requests"),8);
  assert.equal(rate("we did exceed 18000 requests"),5);
  assert.equal(rate("did not exceed 1800 requests"),5);
});
test("retry structured output rejection without weakening the schema",async()=>{
  const schema={type:"object"};
  let calls=0;
  const run=reportClient({async generateResponse(opts){
    assert.equal(opts.reportSchema,schema);
    if(++calls===1)throw Object.assign(Error("missing coverage"),{status:400,code:"json_validate_failed"});
    return {content:"{}",finishReason:"stop"};
  }},"primary",true);
  await run([],0,schema);
  assert.equal(calls,2);
});
test("prospective cost verification distinguishes capacity from a savings comparison",()=>{
  const rate=(content:string)=>validateReport({summary,questionEvaluations:[{...item,score:8,coverage:"direct",supportingExcerpt:content}]},
    [{role:"assistant",content:"What metric will you use to validate the 15% saving?"},{role:"user",content}]).insights.questionEvaluations![0].score;
  assert.equal(rate("We need 96 GPUs with 30% headroom and fixed cost per GPU."),5);
  assert.equal(rate("Compare GPU cost per decision against the baseline at equal throughput."),8);
});
test("planned metrics cannot verify savings, and citations must come from the paired answer",()=>{
  function grade(content:string,supportingExcerpt:string) {
    return validateReport({summary,questionEvaluations:[{...item,score:9,coverage:"direct",supportingExcerpt}]},
      [{role:"assistant",content:"What metrics did you use to validate the cost reduction?"},{role:"user",content}]).insights.questionEvaluations![0];
  }
  assert.equal(grade("I'd start with raw demand and calculate GPU headroom.","calculate GPU headroom").score,5);
  assert.equal(grade("We measured cost per request.","We compared invoices").score,5);
  assert.equal(grade("We compared invoices before and after.","We compared invoices").score,9);
});
test("percentages do not establish amounts and an evaluator conversion error is not a candidate penalty",()=>{
  function grade(question:string,answer:string,evaluation="Good") {
    return validateReport({summary,questionEvaluations:[{...item,evaluation,coverage:"direct"}]},
      [{role:"assistant",content:question},{role:"user",content:answer}]).insights.questionEvaluations![0];
  }
  assert.equal(grade("What was your infrastructure budget size and key constraint?","We cut costs 15%.").score,5);
  assert.equal(grade("What was the size of your budget?","We saved 20 percent.").score,2);
  assert.equal(grade("What was the size of your budget?","$5M after a 20% cut").score,7);
  assert.equal(grade("What was your budget variance?","15%").score,7);
  const corrected=grade("What was the multiplier?","1.43","1.43× (≈ 33% increase)");
  assert.match(corrected.evaluation,/43%/);
  assert.equal(corrected.score,7);
});
test("question scores respect missing or partial evidence without lifting low scores",()=>{
  for (const [coverage,score,expected] of [
    ["missing",8,2],["partial",8,5],["partial",2,2],["direct",8,8],
  ] as const) {
    const result=validateReport({summary,questionEvaluations:[{...item,score,coverage}]},turns);
    assert.equal(result.insights.questionEvaluations?.[0].score,expected);
  }
});
test("tone observations are limited to evaluated questions from the conversation",()=>{
  const segment={tone:"Neutral",confidence:"High",notes:"Clear answer"};
  const saved=validateReport({summary,questionEvaluations:[item],toneAnalysis:{
    overall:"Neutral",details:"Clear answers",segments:[
      {...segment,question:"Unasked plan item?"},{...segment,question:turns[0].content}
    ]
  }},turns);
  assert.deepEqual(saved.insights.toneAnalysis?.segments.map(s=>s.question),[turns[0].content]);
});
test("warm-up and timed closing cannot change competency or interview scores", () => {
  const transcript = [...turns,
    {role:"ASSISTANT",content:"Thanks for sharing. Could you tell me a little about yourself?"},
    {role:"USER",content:"I worked in operations."},
    {role:"ASSISTANT",content:"We're nearly out of time. You can add a final detail before the timer ends."},
    {role:"USER",content:"Thank you."}];
  const report = validateReport({summary,
    questionEvaluations:[item,{...item,questionTurn:5,answerTurn:6},{...item,questionTurn:7,answerTurn:8}],
    criteriaEvaluations:[{answerTurn:6,name:"Operations",reasoning:"Unsupported",score:1},
      {answerTurn:2,name:"Monitoring",reasoning:"Tracked failures",score:8}]
  },transcript,[{name:"Operations",description:"Operations"},{name:"Monitoring",description:"Monitoring"}]);
  assert.deepEqual(report.insights.questionEvaluations?.map(q=>q.score),[7]);
  assert.deepEqual(report.insights.criteriaEvaluations?.map(c=>c.name),["Monitoring"]);
  assert.deepEqual(report.insights.unscoredCriteria,["Operations"]);
});
test("report verifies answer ownership, removes duplicates and repairs list fields",()=>{
  const saved=validateReport({summary,questionEvaluations:[item,item,{...item,questionTurn:3},{...item,questionTurn:5}],notableQuotes:[turns[0].content,turns[1].content]},turns);
  assert.equal(saved.insights.questionEvaluations?.length,1);
  assert.deepEqual(saved.insights.questionEvaluations?.[0].highlights,["Tracked failures"]);
  assert.deepEqual(saved.insights.notableQuotes,[turns[1].content]);
});
test("no credit from an unasked question, a CV claim or a malformed score",()=>{
  for(const change of [{answerTurn:3},{score:11},{questionTurn:5},{highlights:{}}]){
    assert.throws(()=>validateReport({summary,questionEvaluations:[{...item,...change}]},turns));
  }
});
test("an unassessed criterion stays unscored",()=>{
  const saved=validateReport({summary,criteriaEvaluations:[{name:"Cost",score:null,answerTurn:null},{name:"Delivery",score:6,reasoning:"Queue",answerTurn:4}]},turns,[{name:"Delivery",description:"Delivery"},{name:"Cost",description:"Cost"}]);
  assert.deepEqual(saved.insights.unscoredCriteria,["Cost"]);
});
test("provider throttle switches models, respects cooldown and isolates personal credentials",async()=>{
  const calls:string[]=[];
  const provider={async generateResponse({model}:{model?:string}){
    calls.push(model!);
    if(model!=="openai/gpt-oss-20b")throw Object.assign(Error("limited"),{status:429});
    return {content:"{}",finishReason:"stop"};
  }};
  const primary="openai/gpt-oss-120b";
  const run=reportClient(provider,primary,true);
  await run([]);await run([]);
  assert.deepEqual(calls,[primary,"openai/gpt-oss-20b","openai/gpt-oss-20b"]);
  await assert.rejects(reportClient(provider,primary,false)([]));
  assert.equal(calls.at(-1),primary);
  assert.equal(calls.length,4);
});
test("reject sign-offs and duplicates but allow clarification",()=>{
  const previous=["Which lease timeout would you choose for replay?"];
  assert.equal(safeProbe("That concludes the interview.",previous,false),false);
  assert.equal(safeProbe("Which lease timeout would you choose for replay?",previous,false),false);
  assert.equal(safeProbe(previous[0],previous,true),true);
  assert.equal(safeProbe("How would you validate it under load?",previous,false),true);
  assert.match(glossary("What is p99?", "GPU HTTP"),/p99, GPU, HTTP/);
});

import { percentageConflict } from "../src/lib/ai/arithmetic";
test("explicit arithmetic errors are held for review and later evidence remains eligible",()=>{
  const claim="700 requests per second per GPU worker, which is 70% of the nominal 900 RPs capacity.";
  assert.equal(percentageConflict(claim)?.expected,630);
  assert.equal(percentageConflict("70% of 900 is 630"),undefined);
  assert.equal(percentageConflict("70% of 900 is 700")?.expected,630);
  assert.equal(percentageConflict("70% of 900 is approximately 650"),undefined);
  const result=validateReport({summary,questionEvaluations:[item,{...item,questionTurn:3,answerTurn:4}]},
    [turns[0],{role:"USER",content:claim},turns[2],{role:"USER",content:"I should correct that to 630."}]);
  assert.equal(result.insights.questionEvaluations?.length,1);
  assert.match(result.insights.keyInsights[0],/630/);
});

import { transcribeWithFallback,whisperTurbo } from "../src/lib/ai/whisper-fallback";
import { ModelCooldowns } from "../src/lib/ai/model-cooldowns";
test("technical speech prefers full Whisper and uses Turbo when limited",async()=>{
  const form=new FormData();form.set("model",whisperTurbo);
  const models:unknown[]=[];
  const response=await transcribeWithFallback(form,async body=>{
    models.push(body.get("model"));
    return new Response(null,{status:models.length===1?429:200});
  },true,new ModelCooldowns(),true);
  assert.equal(response.status,200);
  assert.deepEqual(models,["whisper-large-v3",whisperTurbo]);
});
test("Whisper Turbo quota retries original audio once and isolates personal sessions",async()=>{
  const models:unknown[]=[];
  const cooldowns=new ModelCooldowns();
  const form=new FormData();
  form.set("file",new Blob(["same PCM"]),"answer.wav");
  const send=async (body:FormData)=>{
    const model=body.get("model");
    models.push(model);
    assert.equal(await (body.get("file") as Blob).text(),"same PCM");
    return model===whisperTurbo ? new Response(null,{status:429,headers:{"retry-after":"720"}}) : new Response("ok");
  };
  for(const platform of [true,true,false]){
    form.set("model",whisperTurbo);
    assert.equal((await transcribeWithFallback(form,send,platform,cooldowns)).status,platform?200:429);
  }
  assert.deepEqual(models,[whisperTurbo,"whisper-large-v3","whisper-large-v3",whisperTurbo]);
});
test("Whisper rejects invalid credentials without sending the audio again",async()=>{
  const form=new FormData();form.set("model",whisperTurbo);
  let calls=0;
  const r=await transcribeWithFallback(form,async()=>{calls++;return new Response(null,{status:401})},true,new ModelCooldowns());
  assert.equal(r.status,401);assert.equal(calls,1);
});

test("valid JSON preserves curly quotes and code fences in evidence", async () => {
  const {extractJson}=await import("../src/lib/ai/extract-json");
  const data={summary:"The candidate chose \u201ccaching\u201d and explained "+String.fromCharCode(96).repeat(3)+"sql"};
  assert.deepEqual(extractJson(JSON.stringify(data)), data);
});

test("report repair rotates providers within the same platform and verifies the speaker",async()=>{
  const {generateValidatedReport}=await import("../src/lib/ai/generate-validated-report");
  const calls:string[]=[];
  const provider={async generateResponse({model}:{model?:string}){
    calls.push(model!);
    return {finishReason:"stop",content:calls.length===1?"{bad":JSON.stringify({summary,questionEvaluations:[item]})};
  }};
  const saved=await generateValidatedReport(provider,"qa-primary",true,["test",turns]);
  assert.equal(calls.length,2);
  assert.notEqual(calls[0],calls[1]);
  assert.equal(saved.insights.questionEvaluations?.[0].evidence,turns[1].content);
});

test("structured report citations bind to real answers and never overwrite an invalid question", async()=>{
  const {attachQuestions,reportSchema}=await import("../src/lib/ai/report-schema");
  const pairs=new Map([[2,1],[4,3]]);
  const rating={answerTurn:4,score:7,evaluation:"A concrete implementation"};
  const saved=validateReport(attachQuestions({summary,questionEvaluations:[rating]},pairs),turns);
  assert.equal(saved.insights.questionEvaluations?.[0].question,turns[2].content);
  for(const q of [{...rating,answerTurn:3},{...rating,questionTurn:1}]) {
    assert.throws(()=>validateReport(attachQuestions({summary,questionEvaluations:[q]},pairs),turns));
  }
  const schema=reportSchema([2,4],["Reliability"],false);
  assert.equal(schema.additionalProperties,false);
  assert.ok(schema.required.includes("criteriaEvaluations"));
});
