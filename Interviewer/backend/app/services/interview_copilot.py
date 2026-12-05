"""
Interview Copilot Service — Generate dynamic, context-aware follow-up questions
using Azure OpenAI (gpt-4o) and structured LLM reasoning.
"""

import json
import logging
from functools import lru_cache
from typing import List, Dict, Any

from openai import AsyncOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential

from app.config import get_settings
from app.schemas.interview import SuggestedQuestion

logger = logging.getLogger(__name__)

COPILOT_PROMPT = """You are an expert technical interviewer and hiring copilot.
Your job is to generate exactly 3 highly relevant, contextual follow-up questions to ask the candidate, based on:
1. The Job Description Rubric
2. The Candidate's Resume Claims
3. The Current Interview Section
4. The running transcript of what has been spoken so far.

Current Interview Section: {current_section}
Role Category: {role_category}

JD Rubric:
---
{rubric_json}
---

Candidate Resume & Claims:
---
{resume_json}
---

Running Transcript:
---
{transcript}
---

Generate exactly 3 suggested questions following the current section focus:
- "common_core": General core competencies required for the role, aligning with the must-haves.
- "resume_validation": Probe specific claims, metrics, or projects in the candidate's resume to check if they actually owned the work.
- "adaptive_depth": Dynamic technical or domain deep-dive. Adjust the technical difficulty based on their previous answers. If they did well, raise the bar; if they struggled, probe fundamental concepts.
- "scenario_problem": Present a role-appropriate problem scenario. For Technical roles, ask a system design/coding problem. For Business roles, ask a business case study/operational scenario. For Hybrid roles, ask a cross-functional trade-off scenario.

Return ONLY a valid JSON object matching this schema (do not wrap in markdown or backticks):
{{
  "suggestions": [
    {{
      "question": "The actual follow-up question to ask",
      "reason": "Internal reasoning for the interviewer (e.g., 'Candidate mentioned PyTorch but did not explain how they handled out-of-memory errors.')",
      "skill_tested": "The skill or competency being tested",
      "priority": 1,
      "question_type": "Clarification"
    }}
  ]
}}

Valid question_type values: Clarification, Technical Depth, Evidence, Scenario, Contradiction, Project Ownership, Failure Analysis.
Keep priority from 1 (highest priority/immediate) to 3.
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
    try:
        return json.loads(raw)
    except Exception as e:
        logger.error("Failed to parse JSON response from Copilot LLM: %s. Raw content: %s", e, raw)
        return {"suggestions": []}

@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
async def _call_copilot_api(
    current_section: str,
    role_category: str,
    rubric_json: str,
    resume_json: str,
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
                    "You are a live interviewing copilot. "
                    "Suggest the best 3 follow-up questions based on the transcript and candidate claims. "
                    "Return only valid JSON."
                ),
            },
            {
                "role": "user",
                "content": COPILOT_PROMPT.format(
                    current_section=current_section,
                    role_category=role_category,
                    rubric_json=rubric_json,
                    resume_json=resume_json,
                    transcript=transcript
                ),
            },
        ],
        response_format={"type": "json_object"},
        temperature=0.3,
        max_tokens=1500,
    )
    return response.choices[0].message.content or "{}"

async def generate_copilot_questions(
    current_section: str,
    role_category: str,
    rubric: dict,
    parsed_resume: dict,
    transcript: str
) -> List[SuggestedQuestion]:
    """
    Generate 3 ranked follow-up questions.
    """

    try:
        raw = await _call_copilot_api(
            current_section=current_section,
            role_category=role_category,
            rubric_json=json.dumps(rubric, indent=2),
            resume_json=json.dumps(parsed_resume, indent=2),
            transcript=transcript
        )
        data = _parse_json(raw)
        
        suggestions = []
        for s in data.get("suggestions", []):
            suggestions.append(SuggestedQuestion(
                question=s.get("question", ""),
                reason=s.get("reason", ""),
                skill_tested=s.get("skill_tested", ""),
                priority=int(s.get("priority", 2)),
                question_type=s.get("question_type", "Clarification")
            ))
        return suggestions
    except Exception as e:
        logger.error("Failed to generate copilot questions via Azure OpenAI: %s", e)
        raise e


