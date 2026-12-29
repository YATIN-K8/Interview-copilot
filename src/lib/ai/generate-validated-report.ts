import { buildSummaryPrompt } from "./prompts/summary";
import { needsAudioReview } from "./transcript-quality";
import { scoreablePrompt, validateReport } from "./validated-report";
import { extractJson } from "./extract-json";
import { reportClient } from "./report-client";
import { attachQuestions, reportSchema } from "./report-schema";
import type { LLMProvider } from "./types";

export async function generateValidatedReport(
  provider: Pick<LLMProvider,"generateResponse">,
  model: string,
  platformGroq: boolean,
  args: Parameters<typeof buildSummaryPrompt>,
) {
  const generate=reportClient(provider,model,platformGroq);
  const [,turns,,criteria,,,drawings]=args;
  // Plans can include questions never spoken. Research prompts retain their topic list.
  args = [...args];
  args[8]=true;
  let messages=buildSummaryPrompt(...args);
  let attempt=0;
  const pairs: number[][] = [];
  let question=0;
  turns.forEach((t,i)=>{
    if(t.role.toLowerCase()==="assistant") {
      question=scoreablePrompt(t.content) ? i+1 : 0;
    } else if(question && t.role.toLowerCase()==="user" && !needsAudioReview(turns,i)) pairs.push([question,i+1]);
  });
  const questionByAnswer = new Map(pairs.map(([q,a])=>[a,q]));
  const schema = platformGroq && pairs.length ? reportSchema([...questionByAnswer.keys()],
    criteria?.map(c=>c.name)??[], !!args[4]?.some(q=>q.type==="RESEARCH")) : undefined;
  const guide = "Return only JSON. Valid [questionTurn,answerTurn] pairs from the transcript are "+
    JSON.stringify(pairs)+". Use only these turn numbers for scores. Use exact rubric names. Do not score unsupported criteria. "+
    "Use integer scores 1 through 10. Do not copy example numbers. Omit unassessed items. Ignore recognition fragments and interrupted speech in the summary and all ratings. Never penalize a candidate for missing audio. Use string arrays for highlights and improvements. "+
    "For each evaluation identify the request in requestedEvidence. In supportingExcerpt copy 4-10 consecutive words verbatim from the paired answer (or the full shorter answer), never paraphrase or join fragments. Use an empty string only for no evidence. "+
    "Score independently: 1 unrelated, 2 mentions topic only, 3 relevant idea without execution, 4 incomplete execution, 5 substantial but missing an essential part, 6 complete but superficial, 7 complete with concrete method, 8 adds clear rationale, 9 also addresses tradeoffs and verification, 10 exceptional with limitations. Assess only what was asked. Do not require past results for hypothetical questions or metrics for an introduction. "+
    "A hypothetical response cannot establish a past action. Resource sizing, input metrics and proposed dashboards cannot establish verified outcomes. For past validation require actual measurement of the requested outcome against a baseline or control. For a past decision require who did what and why. Give at most partial credit when the requested outcome or decision is absent. Do not let sophistication of unrelated detail raise scores. "+
    "Always include coverage (missing, partial, direct). For multipart prompts check each requested part separately. Missing means the requested fact or decision was absent, even if related facts were supplied (1-2). Partial means at least one requested part was answered but another was missing (3-5). Direct means all essential parts were addressed. Only direct answers with evidence merit 7+. A design description alone does not explain how to test it. When asked to validate multiple properties require a test and expected result for each. "+
    "When asked for a quantity, identify the value and units in the answer. A relative change does not establish an absolute amount. For a derivation, check that the calculation actually produces the requested result. State the specific gap in the evaluation. "+
    "Hypothetical plans cannot establish prior experience. A proposed mechanism is not measured validation. If asked for trade-offs or measurements, identify what was compared or actually measured. "+
    "Never use another turn to fill gaps in a question score. Explicitly note missing evidence in the summary. Copy tone segment questions verbatim from answered interviewer turns."+
    (schema ? " Include questionTurn and answerTurn from the valid pairs in questionEvaluations. Criteria use only answerTurn." : "");
  messages.push({role:"user",content:guide});
  let textOnly=false;
  for(;;){
    const response=await generate(messages,attempt,schema).catch(error=>{
      if(textOnly||!drawings?.some(d=>d.imageDataUrl)||!(error instanceof Error)||
        !/image.*not supported|vision.*not supported|does not support.*image/i.test(error.message))throw error;
      textOnly=true;
      const fallback:typeof args=[...args];
      fallback[6]=drawings.map(d=>({...d,imageDataUrl:null}));
      messages=buildSummaryPrompt(...fallback);
      messages.push({role:"user",content:guide});
      return generate(messages,attempt,schema);
    });
    try {
      const parsed=extractJson(response.content);
      const report=validateReport(schema ? attachQuestions(parsed,questionByAnswer) : parsed,turns,criteria);
      if(response.finishReason==="length")throw Error("Truncated report");
      return report;
    } catch(error){
      if(attempt>=2||!platformGroq)throw error;
      attempt++;
      messages=[...messages.slice(0,-1),{role:"user",content:guide+
        " Regenerate a compact report. Use one sentence per evaluation. Include summary, themes, keyInsights, questionEvaluations and criteriaEvaluations. Omit optional tone segments. Never invent evidence."}];
    }
  }
}
