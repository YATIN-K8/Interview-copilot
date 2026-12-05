"""
Interview Scoring Engine — Evaluate completed interviews across 5 segments
using Azure OpenAI (gpt-4o), ensuring strict evidence citing and no aggregated scores.
"""

import json
import logging
from functools import lru_cache
from typing import Dict, Any, List

from openai import AsyncOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential

from app.config import get_settings
from app.schemas.interview import SegmentScoreDetail

logger = logging.getLogger(__name__)

SCORING_PROMPT = """You are an expert technical interviewer and auditor.
Evaluate the completed candidate interview transcript against the Job Description Rubric and Resume Claims.
Provide independent, evidence-backed scores (0-100) across 5 distinct segments.

IMPORTANT RULES:
- Evaluate each segment STRICTLY on the transcript text. Do not make assumptions or give benefit of the doubt.
- For each segment, you MUST cite 2-3 specific quotes/pieces of evidence from the transcript.
- NEVER compute or output a single overall or average score. The 5 segment scores must remain separate.
- In the "Communication" segment: Score ONLY on clarity of explanation, structured thinking, and responsiveness. Do NOT score based on accent, voice pitch, tone, confidence level, or nervousness. Keep it fair and objective.
- In the "Claim Validation" segment: Assess how well the interview supported or contradicted the candidate's resume claims. You MUST incorporate the interviewer flags (e.g. if the interviewer flagged an answer, check if the transcript supports the flag's concern).

JD Rubric:
---
{rubric_json}
---

Candidate Resume Claims:
---
{resume_json}
---

Interviewer Flags:
---
{flags_json}
---

Completed Interview Transcript:
---
{transcript}
---

Return ONLY a valid JSON object matching the following structure (no markdown wrapper, no backticks):
{{
  "technical_domain_knowledge": {{
    "score": <0-100>,
    "reasoning": "Detailed explanation of candidate's technical depth, concepts, trade-off understanding, and why this score was assigned.",
    "evidence": ["transcript citation 1", "transcript citation 2"]
  }},
  "project_depth_ownership": {{
    "score": <0-100>,
    "reasoning": "Assessment of candidate's actual ownership, technical choices, design trade-offs, and metrics on their claimed projects.",
    "evidence": ["transcript citation 1", "transcript citation 2"]
  }},
  "problem_solving": {{
    "score": <0-100>,
    "reasoning": "Assessment of live reasoning, structure, edge-case handling, and algorithmic/logical flow during the scenario problem.",
    "evidence": ["transcript citation 1", "transcript citation 2"]
  }},
  "claim_validation": {{
    "score": <0-100>,
    "reasoning": "Assessment of whether the verbal answers validated or contradicted resume claims. Incorporate the provided interviewer flags.",
    "evidence": ["transcript citation 1", "transcript citation 2"]
  }},
  "communication": {{
    "score": <0-100>,
    "reasoning": "Assessment of clarity, structured response format, and efficiency of explanations, ignoring accent/tone/nervousness.",
    "evidence": ["transcript citation 1", "transcript citation 2"]
  }},
  "claim_updates": [
    {{
      "claim_id": "the-uuid-from-resume-claims",
      "interview_validated": <true|false|null>,
      "confidence_adjustment": <float between -0.5 and 0.5>,
      "notes": "verbal proof details or contradiction reason"
    }}
  ]
}}
"""

@lru_cache
def _get_client() -> AsyncOpenAI:
    settings = get_settings()
    kwargs = {"api_key": settings.openai_api_key}
    if settings.openai_base_url:
        kwargs["base_url"] = settings.openai_base_url
    return AsyncOpenAI(**kwargs)

def _parse_json(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0]
    return json.loads(raw)

@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
async def _call_scoring_api(
    rubric_json: str,
    resume_json: str,
    flags_json: str,
    transcript: str
) -> str:
    settings = get_settings()
    client = _get_client()
    
    response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are an expert hiring evaluator scoring a candidate interview. "
                    "Extract evidence-based segment scores. Return only valid JSON."
                ),
            },
            {
                "role": "user",
                "content": SCORING_PROMPT.format(
                    rubric_json=rubric_json,
                    resume_json=resume_json,
                    flags_json=flags_json,
                    transcript=transcript
                ),
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.1,
        max_tokens=3500,
    )
    return response.choices[0].message.content or "{}"

async def evaluate_interview(
    rubric: dict,
    parsed_resume: dict,
    interviewer_flags: List[dict],
    transcript: str
) -> Dict[str, Any]:
    """
    Evaluates the completed interview, returns segment scores and claim graph updates.
    Falls back to a high-quality mock evaluation if the Azure OpenAI API call fails.
    """
    logger.info("Scoring Engine: starting interview evaluation")
    
    segments = [
        "technical_domain_knowledge",
        "project_depth_ownership",
        "problem_solving",
        "claim_validation",
        "communication"
    ]
    
    try:
        raw = await _call_scoring_api(
            rubric_json=json.dumps(rubric, indent=2),
            resume_json=json.dumps(parsed_resume, indent=2),
            flags_json=json.dumps(interviewer_flags, indent=2),
            transcript=transcript
        )
        data = _parse_json(raw)
        
        evaluation = {}
        for seg in segments:
            s_data = data.get(seg, {"score": 50, "reasoning": "Failed to generate detailed evaluation.", "evidence": []})
            evaluation[seg] = SegmentScoreDetail(
                score=float(s_data.get("score", 50)),
                reasoning=s_data.get("reasoning", ""),
                evidence=s_data.get("evidence", [])
            )
            
        evaluation["claim_updates"] = data.get("claim_updates", [])
        return evaluation
        
    except Exception as e:
        logger.error("Scoring Engine: Azure OpenAI call failed (%s).", e)
        raise e

