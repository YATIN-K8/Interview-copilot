const text = {type:"string"};
const array = (items:object) => ({type:"array",items});
const strings = array(text);
const object = (properties:Record<string,object>) => ({
  type:"object", additionalProperties:false, properties, required:Object.keys(properties),
});

// The validator checks each cited pair against the transcript.
export function reportSchema(answers:number[], rubric:string[], research:boolean) {
  const evidence = {
    answerTurn:{type:"integer",enum:answers},
    score:{type:"integer",enum:[1,2,3,4,5,6,7,8,9,10]},
  };
  return object({
    summary:text, themes:strings, keyInsights:strings, notableQuotes:strings,
    sentiment:object({overall:{type:"string",enum:["positive","neutral","negative"]},details:text}),
    questionEvaluations:array(object({questionTurn:{type:"integer"},answerTurn:evidence.answerTurn,
      requestedEvidence:text,supportingExcerpt:text,
      coverage:{type:"string",enum:["missing","partial","direct"]},
      evaluation:text,score:evidence.score,highlights:strings,improvements:strings})),
    ...(rubric.length ? {criteriaEvaluations:array(object({
      ...evidence,name:{type:"string",enum:[...new Set(rubric)]},reasoning:text,
    }))} : {}),
    toneAnalysis:object({overall:text,details:text,segments:array(object({
      question:text,tone:text,confidence:text,notes:text,
    }))}),
    ...(research ? {researchFindings:array(object({
      question:text,summary:text,dataPoints:strings,keyTopics:array(object({topic:text,details:text})),
    }))} : {}),
  });
}

export function attachQuestions(raw:Record<string,unknown>, pairs:Map<number,number>) {
  if (!Array.isArray(raw.questionEvaluations)) return raw;
  return {...raw,questionEvaluations:raw.questionEvaluations.map(item=>{
    if (!item || typeof item!=="object" || "questionTurn" in item) return item;
    return {...item,questionTurn:pairs.get(item.answerTurn)};
  })};
}
