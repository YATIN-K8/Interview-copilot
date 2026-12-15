import { buildSummaryPrompt } from "./prompts/summary";
import { validateReport } from "./validated-report";
import { extractJson } from "./extract-json";
import { reportClient } from "./report-client";
import type { LLMProvider } from "./types";

export async function generateValidatedReport(
  provider: Pick<LLMProvider,"generateResponse">,
  model: string,
  platformGroq: boolean,
  args: Parameters<typeof buildSummaryPrompt>,
) {
  const generate=reportClient(provider,model,platformGroq);
  const [,turns,,criteria,,,drawings]=args;
  // For long Groq calls the spoken questions already appear in the numbered transcript.
  if(platformGroq && turns.reduce((sum,t)=>sum+t.content.length,0)>7000)args[8]=true;
  let messages=buildSummaryPrompt(...args);
  let repaired=false;
  let textOnly=false;
  for(;;){
    const response=await generate(messages).catch(error=>{
      if(textOnly||!drawings?.some(d=>d.imageDataUrl)||!(error instanceof Error)||
        !/image.*not supported|vision.*not supported|does not support.*image/i.test(error.message))throw error;
      textOnly=true;
      const fallback:typeof args=[...args];
      fallback[6]=drawings.map(d=>({...d,imageDataUrl:null}));
      messages=buildSummaryPrompt(...fallback);
      return generate(messages);
    });
    try {
      const parsed=extractJson(response.content);
      const report=validateReport(parsed,turns,criteria);
      if(response.finishReason==="length")throw Error("Truncated report");
      return report;
    } catch(error){
      if(repaired||!platformGroq)throw error;
      repaired=true;
      messages=[...messages,{role:"user",content:
        "Return valid, compact JSON. For each score cite an integer answerTurn from a Participant turn. For each question cite the preceding Interviewer questionTurn. Omit unassessed items. Use exact rubric names and string arrays. Limit each explanation to one sentence."}];
    }
  }
}
