/**
 * Interview Copilot AI Services — TypeScript port of all Python OpenAI services.
 * JD Analyzer, Resume Parser, Resume Scorer, Interview Copilot, Scoring Engine.
 */

import OpenAI from "openai";

// ── Shared client ─────────────────────────────────────────────────────────────

let _client: OpenAI | null = null;
function getClient(): OpenAI {
  if (!_client) {
    _client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY!,
      baseURL: process.env.OPENAI_BASE_URL,
    });
  }
  return _client;
}

async function callJson(system: string, user: string, maxTokens = 2000): Promise<Record<string, unknown>> {
  const client = getClient();
  const res = await client.chat.completions.create({
    model: "openai/gpt-oss-120b",
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    response_format: { type: "json_object" },
    temperature: 0.1,
    max_tokens: maxTokens,
  });
  const raw = res.choices[0].message.content ?? "{}";
  return JSON.parse(raw);
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface JDRubric {
  must_haves: string[];
  preferred: string[];
  min_experience_years: number;
  domain: string;
  role_category: "technical" | "business" | "hybrid";
  key_skills: string[];
  primary_segments: string[];
  extraction_confidence: number;
  jd_text?: string;
}

export interface ResumeClaim {
  claim_id: string;
  text: string;
  category: string;
  skill_tags: string[];
  evidence_present: boolean;
  evidence_details: string;
  confidence: number;
}

export interface ParsedResume {
  candidate_name: string;
  email: string | null;
  total_experience_years: number;
  education: { degree: string; institution: string; year: number | null }[];
  skills: string[];
  claims: ResumeClaim[];
  raw_sections: Record<string, string>;
}

export interface SuggestedQuestion {
  question: string;
  reason: string;
  skill_tested: string;
  priority: number;
  question_type: string;
}

export interface SegmentScore {
  score: number;
  reasoning: string;
  evidence: string[];
}

export interface InterviewEvaluation {
  technical_domain_knowledge: SegmentScore;
  project_depth_ownership: SegmentScore;
  problem_solving: SegmentScore;
  claim_validation: SegmentScore;
  communication: SegmentScore;
  claim_updates: { claim_id: string; interview_validated: boolean | null; confidence_adjustment: number; notes: string }[];
}

// ── JD Analyzer ───────────────────────────────────────────────────────────────

const SEGMENT_MAP: Record<string, string[]> = {
  technical: ["Technical / Domain Knowledge", "Project Depth & Ownership"],
  business: ["Problem Solving", "Communication"],
  hybrid: ["Technical / Domain Knowledge", "Problem Solving", "Communication"],
};

const EXTRACTION_PROMPT = (roleTitle: string, jdText: string) => `
You are an expert JD analyzer. Extract a structured hiring rubric from the job description below.

Job Title: ${roleTitle}

Job Description:
---
${jdText}
---

Return ONLY valid JSON — no markdown fences, no explanation. Schema:
{
  "must_haves": ["non-negotiable requirements"],
  "preferred": ["nice-to-have requirements"],
  "min_experience_years": <integer>,
  "domain": "<primary domain>",
  "role_category": "<technical | business | hybrid>",
  "key_skills": ["top 8-10 skills mentioned"],
  "extraction_confidence": <float 0-1>
}

Rules:
- Only extract what is EXPLICITLY stated in the JD. Do NOT infer.
- If a field cannot be determined, use an empty list or 0.
`;

const VALIDATION_PROMPT = (jdText: string, rubricJson: string) => `
You are a strict JD auditor. Verify the extracted rubric is grounded in the original JD.

Job Description (source of truth):
---
${jdText}
---

Extracted Rubric:
---
${rubricJson}
---

For each item in must_haves, preferred, and key_skills — check if it is explicitly in the JD.
Return ONLY valid JSON:
{
  "validated_must_haves": ["items genuinely in the JD"],
  "validated_preferred": ["items genuinely in the JD"],
  "validated_key_skills": ["items genuinely in the JD"],
  "removed_items": ["items NOT supported by the JD"],
  "warnings": ["any concerns"]
}
`;

export async function analyzeJD(
  jdText: string,
  roleTitle: string
): Promise<{ rubric: JDRubric; warnings: string[] }> {
  const extracted = await callJson(
    "You are an expert JD analyzer. Return only valid JSON.",
    EXTRACTION_PROMPT(roleTitle, jdText)
  );
  const validated = await callJson(
    "You are a strict JD auditor. Return only valid JSON.",
    VALIDATION_PROMPT(jdText, JSON.stringify(extracted, null, 2))
  );

  const roleCategory = (extracted.role_category as string) ?? "technical";
  const primarySegments = SEGMENT_MAP[roleCategory] ?? SEGMENT_MAP.technical;

  const rubric: JDRubric = {
    must_haves: (validated.validated_must_haves as string[]) ?? (extracted.must_haves as string[]) ?? [],
    preferred: (validated.validated_preferred as string[]) ?? (extracted.preferred as string[]) ?? [],
    min_experience_years: Number(extracted.min_experience_years ?? 0),
    domain: (extracted.domain as string) ?? "",
    role_category: roleCategory as JDRubric["role_category"],
    key_skills: (validated.validated_key_skills as string[]) ?? (extracted.key_skills as string[]) ?? [],
    primary_segments: primarySegments,
    extraction_confidence: Number(extracted.extraction_confidence ?? 0),
    jd_text: jdText,
  };

  const warnings = [...((validated.warnings as string[]) ?? [])];
  const removed = (validated.removed_items as string[]) ?? [];
  if (removed.length) warnings.push(`Removed ${removed.length} ungrounded item(s): ${removed.join(", ")}`);

  return { rubric, warnings };
}

// ── Resume Parser ─────────────────────────────────────────────────────────────

const PARSE_PROMPT = (resumeText: string) => `
You are an expert resume analyst. Parse the resume below into structured, verifiable claims.

Resume Text:
---
${resumeText}
---

Return ONLY valid JSON. Schema:
{
  "candidate_name": "full name",
  "email": "email or null",
  "total_experience_years": <float>,
  "education": [{"degree":"...","institution":"...","year":<int or null>}],
  "skills": ["technical/domain skills explicitly mentioned"],
  "claims": [
    {
      "claim_id": "<uuid>",
      "text": "concise claim statement",
      "category": "<skill|project|experience|education|certification>",
      "skill_tags": ["relevant skill tags"],
      "evidence_present": <true|false>,
      "evidence_details": "supporting detail OR 'none'",
      "confidence": <float 0-1>
    }
  ],
  "raw_sections": {"summary":"...","experience":"...","projects":"...","education":"...","skills":"..."}
}

evidence_present=true ONLY if the resume shows specifics: numbers, tool versions, deployment context.
`;

export async function parseResumeText(resumeText: string): Promise<ParsedResume> {
  if (resumeText.trim().length < 100) {
    throw new Error("Resume text too short — may be a scanned PDF. Use text-based PDF or DOCX.");
  }
  const data = await callJson(
    "You are an expert resume analyst. Extract structured claims from resumes. Return only valid JSON.",
    PARSE_PROMPT(resumeText),
    4000
  );

  const claims: ResumeClaim[] = ((data.claims as Record<string, unknown>[]) ?? []).map((c) => ({
    claim_id: (c.claim_id as string) || crypto.randomUUID(),
    text: (c.text as string) ?? "",
    category: (c.category as string) ?? "skill",
    skill_tags: (c.skill_tags as string[]) ?? [],
    evidence_present: Boolean(c.evidence_present),
    evidence_details: (c.evidence_details as string) ?? "none",
    confidence: Number(c.confidence ?? 0.5),
  }));

  return {
    candidate_name: (data.candidate_name as string) ?? "Unknown",
    email: (data.email as string) ?? null,
    total_experience_years: Number(data.total_experience_years ?? 0),
    education: (data.education as ParsedResume["education"]) ?? [],
    skills: (data.skills as string[]) ?? [],
    claims,
    raw_sections: (data.raw_sections as Record<string, string>) ?? {},
  };
}

// ── Resume Scorer ─────────────────────────────────────────────────────────────

const SCORE_PROMPT = (rubricJson: string, resumeJson: string, dimensionsList: string, jsonFormatList: string) => `
You are an expert technical recruiter and hiring evaluator.
Evaluate the candidate's resume against the job role rubric and produce a detailed, evidence-based fit score.

Role Rubric:
---
${rubricJson}
---

Candidate Parsed Resume:
---
${resumeJson}
---

Score the candidate on each dimension (0-100 each). For each provide:
- raw_score: integer 0-100
- reasoning: 2-3 sentences citing specific evidence from the resume
- evidence_cited: list of specific claims/text from the resume

Dimensions:
${dimensionsList}

Return ONLY valid JSON:
{
  "scores": {
${jsonFormatList}
  },
  "unverified_claims": ["resume claims with zero supporting evidence"]
}

Be strict. Evidence must be in the resume text.
`;

export async function computeFitScore(
  parsedResume: ParsedResume,
  rubric: JDRubric,
  weights: Record<string, number>
): Promise<{ fit_score: number; breakdown: Record<string, number>; details: unknown[]; unverified_claims: string[] }> {
  const dimensionsList = Object.keys(weights)
    .map((dim, i) => `${i + 1}. ${dim}: Evaluate based on this dimension.`)
    .join("\n");
  const jsonFormatList = Object.keys(weights)
    .map((dim) => `    "${dim}": {"raw_score": 0, "reasoning": "...", "evidence_cited": ["..."]}`)
    .join(",\n");

  const data = await callJson(
    "You are an expert hiring evaluator. Produce evidence-based fit scores. Return only valid JSON.",
    SCORE_PROMPT(JSON.stringify(rubric, null, 2), JSON.stringify(parsedResume, null, 2), dimensionsList, jsonFormatList),
    3000
  );

  const scores = (data.scores as Record<string, Record<string, unknown>>) ?? {};
  const details: unknown[] = [];
  const breakdown: Record<string, number> = {};
  let fitScore = 0;

  for (const [dim, weight] of Object.entries(weights)) {
    const d = scores[dim] ?? { raw_score: 0, reasoning: "N/A", evidence_cited: [] };
    const rawScore = Number(d.raw_score ?? 0);
    const weighted = (rawScore * weight) / 100;
    breakdown[dim] = rawScore;
    fitScore += weighted;
    details.push({ sub_score_name: dim, raw_score: rawScore, weighted_contribution: weighted, reasoning: d.reasoning, evidence_cited: d.evidence_cited });
  }

  return {
    fit_score: Math.round(fitScore * 100) / 100,
    breakdown,
    details,
    unverified_claims: (data.unverified_claims as string[]) ?? [],
  };
}

// ── Interview Copilot ─────────────────────────────────────────────────────────

const COPILOT_PROMPT = (currentSection: string, roleCategory: string, rubricJson: string, resumeJson: string, transcript: string) => `
You are an expert technical interviewer and hiring copilot.
Generate exactly 3 highly relevant, contextual follow-up questions to ask the candidate.

Current Interview Section: ${currentSection}
Role Category: ${roleCategory}

JD Rubric:
---
${rubricJson}
---

Candidate Resume & Claims:
---
${resumeJson}
---

Running Transcript:
---
${transcript}
---

Section focus:
- "common_core": General core competencies matching must-haves.
- "resume_validation": Probe specific claims, metrics, or projects.
- "adaptive_depth": Dynamic technical deep-dive. Adjust difficulty based on answers.
- "scenario_problem": Role-appropriate problem scenario.

Return ONLY valid JSON:
{
  "suggestions": [
    {
      "question": "The actual follow-up question",
      "reason": "Internal reasoning for the interviewer",
      "skill_tested": "The skill being tested",
      "priority": 1,
      "question_type": "Clarification"
    }
  ]
}

Valid question_type values: Clarification, Technical Depth, Evidence, Scenario, Contradiction, Project Ownership, Failure Analysis.
`;

export async function generateCopilotQuestions(
  currentSection: string,
  roleCategory: string,
  rubric: Record<string, unknown>,
  parsedResume: Record<string, unknown>,
  transcript: string
): Promise<SuggestedQuestion[]> {
  const data = await callJson(
    "You are a live interviewing copilot. Suggest the best 3 follow-up questions. Return only valid JSON.",
    COPILOT_PROMPT(currentSection, roleCategory, JSON.stringify(rubric, null, 2), JSON.stringify(parsedResume, null, 2), transcript),
    1500
  );
  return ((data.suggestions as Record<string, unknown>[]) ?? []).map((s) => ({
    question: (s.question as string) ?? "",
    reason: (s.reason as string) ?? "",
    skill_tested: (s.skill_tested as string) ?? "",
    priority: Number(s.priority ?? 2),
    question_type: (s.question_type as string) ?? "Clarification",
  }));
}

// ── Scoring Engine ────────────────────────────────────────────────────────────

const SCORING_PROMPT = (rubricJson: string, resumeJson: string, flagsJson: string, transcript: string) => `
You are an expert technical interviewer and auditor.
Evaluate the completed candidate interview transcript against the JD Rubric and Resume Claims.
Provide independent, evidence-backed scores (0-100) across 5 distinct segments.

IMPORTANT RULES:
- Evaluate each segment STRICTLY on the transcript text. Do not make assumptions.
- For each segment, you MUST cite 2-3 specific quotes from the transcript.
- NEVER compute an overall or average score.
- In "Communication": Score ONLY on clarity, structured thinking, responsiveness. NOT on accent/tone.
- In "Claim Validation": Assess how the interview validated/contradicted resume claims. Incorporate interviewer flags.

JD Rubric:
---
${rubricJson}
---

Candidate Resume Claims:
---
${resumeJson}
---

Interviewer Flags:
---
${flagsJson}
---

Completed Interview Transcript:
---
${transcript}
---

Return ONLY valid JSON:
{
  "technical_domain_knowledge": {"score":<0-100>,"reasoning":"...","evidence":["citation1","citation2"]},
  "project_depth_ownership":    {"score":<0-100>,"reasoning":"...","evidence":["citation1","citation2"]},
  "problem_solving":            {"score":<0-100>,"reasoning":"...","evidence":["citation1","citation2"]},
  "claim_validation":           {"score":<0-100>,"reasoning":"...","evidence":["citation1","citation2"]},
  "communication":              {"score":<0-100>,"reasoning":"...","evidence":["citation1","citation2"]},
  "claim_updates": [{"claim_id":"...","interview_validated":<true|false|null>,"confidence_adjustment":<float>,"notes":"..."}]
}
`;

export async function evaluateInterview(
  rubric: Record<string, unknown>,
  parsedResume: Record<string, unknown>,
  interviewerFlags: unknown[],
  transcript: string
): Promise<InterviewEvaluation> {
  const data = await callJson(
    "You are an expert hiring evaluator scoring a candidate interview. Extract evidence-based segment scores. Return only valid JSON.",
    SCORING_PROMPT(JSON.stringify(rubric, null, 2), JSON.stringify(parsedResume, null, 2), JSON.stringify(interviewerFlags, null, 2), transcript),
    3500
  );

  const segments = ["technical_domain_knowledge", "project_depth_ownership", "problem_solving", "claim_validation", "communication"];
  const result: Record<string, SegmentScore> = {};
  for (const seg of segments) {
    const s = (data[seg] as Record<string, unknown>) ?? {};
    result[seg] = {
      score: Number(s.score ?? 50),
      reasoning: (s.reasoning as string) ?? "",
      evidence: (s.evidence as string[]) ?? [],
    };
  }

  return {
    ...(result as Pick<InterviewEvaluation, "technical_domain_knowledge" | "project_depth_ownership" | "problem_solving" | "claim_validation" | "communication">),
    claim_updates: (data.claim_updates as InterviewEvaluation["claim_updates"]) ?? [],
  };
}
