"""
Resume Scorer — Evidence-Based Fit Score via Azure OpenAI (gpt-4o)

Computes a weighted Fit Score across 6 sub-components.
Weights are configurable per role (stored in the JD rubric creation step).

This score is computed ONCE at shortlisting. It is never recalculated
post-interview — the recruiter works from this score alongside the
5 interview segment scores at the final decision stage.

Uses the async OpenAI client — no event loop blocking.
"""

import json
import logging
from datetime import datetime, timezone
from functools import lru_cache

from openai import AsyncOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential

from app.config import get_settings
from app.schemas.resume import FitScoreResponse, FitScoreDetail


logger = logging.getLogger(__name__)

SCORE_PROMPT_TEMPLATE = """You are an expert technical recruiter and hiring evaluator.

Evaluate the candidate's resume against the job role rubric and produce a detailed, evidence-based fit score.

Role Rubric:
---
{rubric_json}
---

Candidate Parsed Resume:
---
{resume_json}
---

Score the candidate on each of the following dimensions (0-100 each). For each provide:
- raw_score: integer 0-100
- reasoning: 2-3 sentences citing specific evidence from the resume
- evidence_cited: list of specific claims/text from the resume that drove the score

Dimensions:
{dimensions_list}

Return ONLY valid JSON (no markdown):
{{
  "scores": {{
{json_format_list}
  }},
  "unverified_claims": ["resume claims with zero supporting evidence"]
}}

Scoring philosophy:
- "Led team of 10" with no context → low skill_evidence
- "Built distributed cache reducing p99 from 800ms to 120ms using Redis Cluster" → high skill_evidence
- Be strict. Evidence must be in the resume text — do not give benefit of the doubt.
"""

@lru_cache
def _get_client() -> AsyncOpenAI:
    settings = get_settings()
    kwargs = {"api_key": settings.openai_api_key}
    if settings.openai_base_url:
        kwargs["base_url"] = settings.openai_base_url
    return AsyncOpenAI(**kwargs)

def _parse(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0]
    return json.loads(raw)

@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
async def _call_score(rubric_json: str, resume_json: str, dimensions_list: str, json_format_list: str) -> str:
    settings = get_settings()
    client = _get_client()
    response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are an expert hiring evaluator. "
                    "Produce evidence-based, strictly grounded fit scores. "
                    "Return only valid JSON."
                ),
            },
            {
                "role": "user",
                "content": SCORE_PROMPT_TEMPLATE.format(
                    rubric_json=rubric_json,
                    resume_json=resume_json,
                    dimensions_list=dimensions_list,
                    json_format_list=json_format_list
                ),
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.1,
        max_tokens=3000,
    )
    return response.choices[0].message.content or "{}"

async def compute_fit_score(
    candidate_id: str,
    role_id: str,
    parsed_resume: dict,
    rubric: dict,
    weights: dict[str, float],
) -> FitScoreResponse:
    logger.info(
        "Resume Scorer: computing fit score for candidate=%s role=%s",
        candidate_id, role_id
    )

    dimensions_list = "\n".join(f"{i+1}. {dim}: Evaluate based on this dimension." for i, dim in enumerate(weights.keys()))
    json_format_list = ",\n".join(f'    "{dim}": {{"raw_score": 0, "reasoning": "...", "evidence_cited": ["..."]}}' for dim in weights.keys())

    try:
        raw = await _call_score(
            rubric_json=json.dumps(rubric, indent=2),
            resume_json=json.dumps(parsed_resume, indent=2),
            dimensions_list=dimensions_list,
            json_format_list=json_format_list
        )
        data = _parse(raw)
        scores = data.get("scores", {})

        def _get(dim: str) -> dict:
            return scores.get(dim, {"raw_score": 0, "reasoning": "N/A", "evidence_cited": []})

        details: list[FitScoreDetail] = []
        breakdown_vals: dict[str, float] = {}

        for dim, weight in weights.items():
            d = _get(dim)
            raw_score = float(d.get("raw_score", 0))
            weighted = raw_score * weight / 100.0
            breakdown_vals[dim] = raw_score
            details.append(FitScoreDetail(
                sub_score_name=dim,
                raw_score=raw_score,
                weighted_contribution=weighted,
                reasoning=d.get("reasoning", ""),
                evidence_cited=d.get("evidence_cited", []),
            ))

        fit_score = sum(d.weighted_contribution for d in details)

        return FitScoreResponse(
            candidate_id=candidate_id,
            role_id=role_id,
            fit_score=round(fit_score, 2),
            breakdown=breakdown_vals,  # Passed directly as dynamic dict
            details=details,
            unverified_claims=data.get("unverified_claims", []),
            computed_at=datetime.now(timezone.utc).isoformat(),
        )
    except Exception as e:
        logger.error("Resume Scorer: Azure OpenAI call failed (%s).", e)
        raise e

