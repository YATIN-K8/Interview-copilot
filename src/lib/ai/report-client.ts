import type { LLMMessage,LLMProvider } from "./types";
type Generate=Pick<LLMProvider,"generateResponse">;
const cooldown=new Map<string,number>();

export function reportClient(provider:Generate,primary:string,platformGroq:boolean){
  const models=platformGroq?[...new Set([primary,"openai/gpt-oss-120b","openai/gpt-oss-20b"])]:[primary];
  return async (messages:LLMMessage[])=>{
    let last:unknown;
    for(const model of models){
      if(platformGroq&&(cooldown.get(model)??0)>Date.now())continue;
      try{
        const response=await provider.generateResponse({messages,json:platformGroq,temperature:0.3,maxTokens:platformGroq?3200:8192,model});
        if(platformGroq)cooldown.delete(model);
        return response;
      }catch(error){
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

