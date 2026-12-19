import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { parseEvaluation, parseQuestions } from "../src/training/lib/ai/parser";
import { buildEvaluationPrompt } from "../src/training/lib/ai/prompts";

test("question bank has distinct English-only prompts with evaluation criteria", () => {
  const rows = readdirSync("prisma/seeds").flatMap(name =>
    JSON.parse(readFileSync("prisma/seeds/"+name, "utf8")));
  assert.equal(new Set(rows.map(q=>q.language+q.questionText)).size,rows.length);
  const normalize = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g, "");
  const prompts = new Set<string>();
  for (const row of rows) {
    const key = normalize(row.questionText);
    assert.ok(key && !prompts.has(key), "Duplicate or empty prompt: " + row.questionText);
    prompts.add(key);
  }
  assert.ok(rows.every(q=>q.language==="en"));
  for (const category of ["technical","coding","system_design","behavioral"]) {
    assert.ok(rows.some(q=>q.category===category));
  }
  for (const q of rows) {
    assert.ok(q.questionText.trim() && q.evaluationCriteria.length);
    assert.ok(["junior","mid","senior"].includes(q.difficulty));
  }
});

test("reviewed prompts have pinned sources, credits and usable scoring material", () => {
  const rows = ["reviewed-english", "expanded-english", "role-english"].flatMap(name =>
    JSON.parse(readFileSync("prisma/seeds/" + name + ".json", "utf8")));
  const approved = new Set([
    "h5bp/Front-end-Developer-Interview-Questions", "sudheerj/reactjs-interview-questions",
    "donnemartin/system-design-primer", "donnemartin/interactive-coding-challenges",
    "aishwaryanr/awesome-generative-ai-guide", "alexeygrigorev/data-science-interviews",
    "trimstray/test-your-sysadmin-skills", "yangshun/tech-interview-handbook",
    "alirezadir/AIMLInterviews", "trekhleb/javascript-algorithms",
  ]);
  const credits = readFileSync("public/practice-sources.txt", "utf8");
  const sources = new Set<string>();
  for (const row of rows) {
    assert.match(row.source, /^https:\/\/github\.com\/[^/]+\/[^/]+\/blob\/[a-f0-9]{40}\/.+\.md#L\d+$/);
    assert.ok(approved.has(new URL(row.source).pathname.split("/").slice(1,3).join("/")));
    assert.ok(credits.includes(row.source));
    assert.ok(!sources.has(row.source));
    sources.add(row.source);
    assert.ok(row.modelAnswer.trim() && row.hints[0].trim());
    assert.ok(row.evaluationCriteria.length >= 2 && row.timeEstimate > 0);
  }
});

test("practice rejects unscored or malformed evaluations and accepts question arrays",()=>{
  const q = {id:"one",text:"What does a database index do?",difficulty:"mid",category:"technical"} as const;
  assert.deepEqual(parseQuestions(JSON.stringify([q])),[q]);
  assert.deepEqual(parseQuestions(JSON.stringify({questions:[q]})),[q]);
  assert.match(buildEvaluationPrompt({...q,evaluationCriteria:["query performance"]},"Lookup speed"),/query performance/);
  const grade = {score:72,criteria:{accuracy:70,depth:74},feedback:"Consider the write cost."};
  assert.equal(parseEvaluation(JSON.stringify(grade)).score,72);
  assert.throws(()=>parseEvaluation(JSON.stringify({...grade,score:110})));
  assert.throws(()=>parseEvaluation("No response"));
});

import {reportGroups,speechText,followUpPrompt,shouldProbe,technicalSpelling} from "../src/training/lib/conversation";

test("spoken practice uses units, ranges and context without leaking a candidate answer into recognition",()=>{
 assert.equal(speechText("50MB in 15-30 seconds on S3"),"fifty megabytes in 15 to 30 seconds on S three");
 assert.equal(technicalSpelling("S3 upload","pre-sign post for S three"),"presigned POST for S3");
 assert.equal(technicalSpelling("reporting dashboard","Airbite to PostgresUL"),"Airbyte to PostgreSQL");
 assert.equal(technicalSpelling("Explain SQL indexes","a cloud front"),"a cloud front");
});

test("report never calls the same competency both strong and weak",()=>{
 const scores=[88,85,81,80,77].map(avgScore=>({avgScore}));
 const {strengths,weaknesses}=reportGroups(scores);
 assert.deepEqual(weaknesses,[scores[4]]);
 assert.ok(strengths.every(x=>!weaknesses.includes(x)));
 assert.deepEqual(reportGroups(scores.slice(0,4)).weaknesses,[]);
});

test("voice follow-ups incorporate the latest reply and bound a single case study",()=>{
 assert.ok(shouldProbe(0,20,1));
 assert.ok(shouldProbe(3,205,1));
 assert.ok(!shouldProbe(4,240,1));
 assert.ok(!shouldProbe(1,271,1));
 assert.match(followUpPrompt("Design a dashboard","Prior turn","I would use CDC",false),/I would use CDC/);
});

import { plannedQuestions } from "../src/training/lib/questions/constants";
import { visiblePractice } from "../src/training/lib/active-practice";

test("five-minute presets respect the question budget and retain an answerable minimum", () => {
  for (const category of ["technical","mixed","system_design","coding"])
    assert.equal(plannedQuestions(category, "mid", 5), 1);
  assert.equal(plannedQuestions("behavioral", "junior", 5), 2);
  assert.equal(plannedQuestions("mixed","mid",30),6);
});

test("practice excludes empty expired sessions while keeping real answers and scores", () => {
  const now = Date.now();
  const clauses = visiblePractice(now).OR!;
  assert.deepEqual(clauses[0], {completedAt:{not:null}});
  assert.deepEqual(clauses[1].messages?.some?.messageType, {in:["message","voice_answer"]});
  for (const minutes of [5,15,30,60])
    assert.deepEqual(clauses.find(c=>c.allowanceMinutes===minutes)?.createdAt, {gt:new Date(now-minutes*60000)});
});
