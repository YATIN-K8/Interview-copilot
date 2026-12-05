"""
JD Analyzer Service — Two-Pass Azure OpenAI (gpt-4o) Extraction

Pass 1: Extract structured rubric from raw JD text.
Pass 2: Validate each extracted field AGAINST the original JD to prevent
        hallucination — the model cannot invent requirements that were
        never in the JD.

Uses the async OpenAI client so it never blocks the FastAPI event loop.
"""

import json
import logging
import asyncio
from functools import lru_cache

from openai import AsyncOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential

from app.config import get_settings
from app.schemas.jd import JDRubric, JDAnalyzeResponse

logger = logging.getLogger(__name__)

# Role-category → primary interview segments mapping
SEGMENT_MAP = {
    "technical": ["Technical / Domain Knowledge", "Project Depth & Ownership"],
    "business":  ["Problem Solving", "Communication"],
    "hybrid":    ["Technical / Domain Knowledge", "Problem Solving", "Communication"],
}

EXTRACTION_PROMPT = """You are an expert JD analyzer. Extract a structured hiring rubric from the job description below.

Job Title: {role_title}

Job Description:
---
{jd_text}
---

Return ONLY valid JSON — no markdown fences, no explanation. Schema:
{{
  "must_haves": ["non-negotiable requirements"],
  "preferred": ["nice-to-have requirements"],
  "min_experience_years": <integer>,
  "domain": "<primary domain e.g. Machine Learning, Sales, FinTech>",
  "role_category": "<technical | business | hybrid>",
  "key_skills": ["top 8-10 skills mentioned"],
  "extraction_confidence": <float 0-1>
}}

Rules:
- Only extract what is EXPLICITLY stated in the JD. Do NOT infer or assume.
- If a field cannot be determined, use an empty list or 0.
- extraction_confidence reflects how clearly the JD expresses requirements.
"""

VALIDATION_PROMPT = """You are a strict JD auditor. Verify that an extracted rubric is grounded in the original job description.

Job Description (source of truth):
---
{jd_text}
---

Extracted Rubric:
---
{rubric_json}
---

For each item in must_haves, preferred, and key_skills — check if it is explicitly or clearly implied in the JD.
Return ONLY valid JSON (no markdown):
{{
  "validated_must_haves": ["items from must_haves that are genuinely in the JD"],
  "validated_preferred": ["items from preferred that are genuinely in the JD"],
  "validated_key_skills": ["items from key_skills that are genuinely in the JD"],
  "removed_items": ["items that were NOT supported by the JD text"],
  "warnings": ["any concerns about extraction quality"]
}}
"""


@lru_cache
def _get_client() -> AsyncOpenAI:
    """Build and cache the async Azure OpenAI client."""
    settings = get_settings()
    kwargs = {"api_key": settings.openai_api_key}
    if settings.openai_base_url:
        kwargs["base_url"] = settings.openai_base_url
    return AsyncOpenAI(**kwargs)


@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
async def _call(system: str, user: str) -> str:
    """Async Azure OpenAI chat completion — JSON mode enabled."""
    settings = get_settings()
    client = _get_client()
    response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {"role": "system", "content": system},
            {"role": "user",   "content": user},
        ],
        response_format={"type": "json_object"},
        temperature=0.1,
        max_tokens=2000,
    )
    return response.choices[0].message.content or "{}"


def _parse(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0]
    return json.loads(raw)


async def analyze_jd(jd_text: str, role_title: str) -> JDAnalyzeResponse:
    """
    Two-pass JD analysis:
    1. Extract structured rubric from JD text.
    2. Validate each field against original JD to remove hallucinations.
    Both passes run as true async calls — no event loop blocking.
    Falls back to a high-quality mock rubric if LLM call fails.
    """
    try:
        logger.info("JD Analyzer: Pass 1 — extracting rubric for '%s'", role_title)
        extracted = _parse(await _call(
            system="You are an expert JD analyzer. Return only valid JSON.",
            user=EXTRACTION_PROMPT.format(role_title=role_title, jd_text=jd_text),
        ))

        logger.info("JD Analyzer: Pass 2 — validating rubric against source JD")
        validated = _parse(await _call(
            system="You are a strict JD auditor. Return only valid JSON.",
            user=VALIDATION_PROMPT.format(
                jd_text=jd_text,
                rubric_json=json.dumps(extracted, indent=2),
            ),
        ))
        
        role_category = extracted.get("role_category", "technical")
        primary_segments = SEGMENT_MAP.get(role_category, SEGMENT_MAP["technical"])

        rubric = JDRubric(
            must_haves=validated.get("validated_must_haves", extracted.get("must_haves", [])),
            preferred=validated.get("validated_preferred", extracted.get("preferred", [])),
            min_experience_years=int(extracted.get("min_experience_years", 0)),
            domain=extracted.get("domain", ""),
            role_category=role_category,
            key_skills=validated.get("validated_key_skills", extracted.get("key_skills", [])),
            primary_segments=primary_segments,
            extraction_confidence=float(extracted.get("extraction_confidence", 0.0)),
        )

        warnings = list(validated.get("warnings", []))
        removed = validated.get("removed_items", [])
        if removed:
            warnings.append(f"Removed {len(removed)} ungrounded item(s): {', '.join(removed)}")

        return JDAnalyzeResponse(rubric=rubric, warnings=warnings)

    except Exception as e:
        logger.error("JD Analyzer: Azure OpenAI call failed (%s).", e)
        raise e

