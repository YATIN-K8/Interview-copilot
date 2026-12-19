import type { LLMMessage,LLMProvider } from "./types";
type Generate=Pick<LLMProvider,"generateResponse">;
const cooldown=new Map<string,number>();

export function reportClient(provider:Generate,primary:string,platformGroq:boolean){
  const models=platformGroq?[...new Set([primary,"openai/gpt-oss-120b","openai/gpt-oss-20b"])]:[primary];
  return async (messages:LLMMessage[], attempt = 0, reportSchema?:Record<string,unknown>)=>{
    let last:unknown;
    const offset = attempt % models.length;
    for(const model of [...models.slice(offset), ...models.slice(0,offset)]){
      if(platformGroq&&(cooldown.get(model)??0)>Date.now())continue;
      try{
        const response=await provider.generateResponse({messages,json:platformGroq,reportSchema,temperature:attempt ? 0 : 0.2,maxTokens:platformGroq?4200:8192,model});
        if(platformGroq)cooldown.delete(model);
        return response;
      }catch(error){
        // A structured output may be rejected before local validation can run.
        if(platformGroq && reportSchema && error instanceof Error &&
          "status" in error && error.status===400 && "code" in error && error.code==="json_validate_failed"){
          last=error;
          continue;
        }
        const {status,headers,name}=error as {status?:number;headers?:{get?:(k:string)=>string|null};name?:string};
        if(!platformGroq||(![408,413,429,500,502,503,504].includes(status??0)&&!["APIConnectionError","APIConnectionTimeoutError","TimeoutError"].includes(name??"")))throw error;
        if(status===429){
          const seconds=Number(headers?.get?.("retry-after"));
          cooldown.set(model,Date.now()+1000*Math.min(86400,seconds>0?seconds:60));
        }
        last=error;
      }
    }
    throw last??Error("Report providers cooling down");
  };
}

