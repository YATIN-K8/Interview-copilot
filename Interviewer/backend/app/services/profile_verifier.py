"""
Profile Verifier Service — Simulates cross-checking candidate resume claims
against simulated external profiles (LinkedIn, GitHub, Naukri) using Azure OpenAI (gpt-4o).
"""

import json
import logging
from functools import lru_cache
from typing import List, Dict, Any

from openai import AsyncOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential

from app.config import get_settings

logger = logging.getLogger(__name__)

VERIFIER_PROMPT = """You are an expert recruitment investigator.
Analyze the candidate's resume and claims. Simulating a check against their external profiles (LinkedIn, GitHub, portfolio websites), identify potential discrepancies, gaps, or areas needing validation.

Candidate Resume Details:
---
{resume_json}
---

Generate 1-3 targeted verification flags. These are not accusations of lying, but rather inconsistencies or areas where external details need manual verification (e.g., project details, timeline overlaps, missing open-source contributions).

Return ONLY a valid JSON array of verification flags, matching this format (no markdown packaging, no backticks):
[
  {{
    "source": "LinkedIn | GitHub | Portfolio | Naukri",
    "reason": "Brief summary of the issue (e.g. 'Project Timeline Discrepancy')",
    "details": "Explanation of what needs to be verified (e.g. 'LinkedIn profile shows employment ended in Aug 2024, but resume lists it as ongoing to present.')"
  }}
]

If there are absolutely no inconsistencies, return an empty array [].
"""

@lru_cache
def _get_client() -> AsyncOpenAI:
    settings = get_settings()
    kwargs = {"api_key": settings.openai_api_key}
    if settings.openai_base_url:
        kwargs["base_url"] = settings.openai_base_url
    return AsyncOpenAI(**kwargs)

def _parse_json(raw: str) -> list:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0]
    try:
        return json.loads(raw)
    except Exception as e:
        logger.error("Failed to parse JSON response from Verifier LLM: %s. Raw: %s", e, raw)
        return []

@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
async def _call_verifier_api(resume_json: str) -> str:
    settings = get_settings()
    client = _get_client()
    
    response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are a background verification analyzer. "
                    "Analyze candidate claims and generate constructive verification flags. "
                    "Return only valid JSON."
                ),
            },
            {
                "role": "user",
                "content": VERIFIER_PROMPT.format(resume_json=resume_json),
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.2,
        max_tokens=1500,
    )
    return response.choices[0].message.content or "[]"

async def verify_profile(parsed_resume: dict) -> List[Dict[str, Any]]:
    """
    Simulates external profile checking on candidate claims and return list of flags.
    """
    try:
        raw = await _call_verifier_api(json.dumps(parsed_resume, indent=2))
        
        # In some cases LLM might return an object {"flags": [...]}, handle both list and dict wrapper
        data = _parse_json(raw)
        if isinstance(data, dict) and "flags" in data:
            data = data["flags"]
        elif isinstance(data, dict):
            # If it's a dict but not wrapped, wrap it if it looks like flags list
            data = [data]
            
        if not isinstance(data, list):
            data = []
            
        return data
    except Exception as e:
        logger.error("Failed to execute profile verification simulation (%s).", e)
        raise e

