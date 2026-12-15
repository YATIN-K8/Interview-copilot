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
