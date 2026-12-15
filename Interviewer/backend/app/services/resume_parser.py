"""
Resume Parser — PDF/DOCX → Structured Claims via Azure OpenAI (gpt-4o)

Extracts verifiable claims from a candidate resume. Each claim is a
discrete, checkable statement. The parser checks whether the resume
itself provides supporting evidence (metrics, deployment context, tool
versions) — not just whether a keyword is present.

Uses the async OpenAI client — no event loop blocking.
"""

import uuid
import json
import logging
import io
from pathlib import Path
from functools import lru_cache

from openai import AsyncOpenAI
from tenacity import retry, stop_after_attempt, wait_exponential

from app.config import get_settings
from app.schemas.resume import ParsedResume, ResumeClaim

logger = logging.getLogger(__name__)

PARSE_PROMPT = """You are an expert resume analyst. Parse the resume below into structured, verifiable claims.

Resume Text:
---
{resume_text}
---

Return ONLY valid JSON (no markdown fences). Schema:
{{
  "candidate_name": "full name",
  "email": "email or null",
  "total_experience_years": <float>,
  "education": [
    {{"degree": "...", "institution": "...", "year": <int or null>}}
  ],
  "skills": ["technical/domain skills explicitly mentioned"],
  "claims": [
    {{
      "claim_id": "<uuid>",
      "text": "concise claim statement",
      "category": "<skill|project|experience|education|certification>",
      "skill_tags": ["relevant skill tags"],
      "evidence_present": <true|false>,
      "evidence_details": "supporting detail (metrics, tools, dataset, deployment context) OR 'none'",
      "confidence": <float 0-1>
    }}
  ],
  "raw_sections": {{
    "summary": "...",
    "experience": "...",
    "projects": "...",
    "education": "...",
    "skills": "..."
  }}
}}

Rules for evidence_present:
- true ONLY if the resume shows specifics: numbers, dataset names, tool versions, deployment context, business outcomes.
- "Worked with Python" → evidence_present=false
- "Built ETL pipeline with Python + Airflow processing 10M records/day" → evidence_present=true
- Do NOT invent evidence not in the resume text.
"""


@lru_cache
def _get_client() -> AsyncOpenAI:
    settings = get_settings()
    kwargs = {"api_key": settings.openai_api_key}
    if settings.openai_base_url:
        kwargs["base_url"] = settings.openai_base_url
    return AsyncOpenAI(**kwargs)


def _extract_text_from_pdf(content: bytes) -> str:
    try:
        from pypdf import PdfReader
        reader = PdfReader(io.BytesIO(content))
        text = "\n".join(page.extract_text() or "" for page in reader.pages)
        return text
    except Exception as e:
        raise ValueError(f"Could not extract text from PDF: {e}") from e


def _extract_text_from_docx(content: bytes) -> str:
    try:
        from docx import Document
        doc = Document(io.BytesIO(content))
        return "\n".join(para.text for para in doc.paragraphs)
    except Exception as e:
        raise ValueError(f"Could not extract text from DOCX: {e}") from e


def extract_text(content: bytes, filename: str) -> str:
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        return _extract_text_from_pdf(content)
    elif suffix in (".docx", ".doc"):
        return _extract_text_from_docx(content)
    else:
        raise ValueError(f"Unsupported file format: {suffix}. Use PDF or DOCX.")


def _parse(raw: str) -> dict:
    raw = raw.strip()
    if raw.startswith("```"):
        raw = raw.split("\n", 1)[-1].rsplit("```", 1)[0]
    return json.loads(raw)


@retry(stop=stop_after_attempt(3), wait=wait_exponential(multiplier=1, min=2, max=10))
async def _call_parse(resume_text: str) -> str:
    settings = get_settings()
    client = _get_client()
    response = await client.chat.completions.create(
        model=settings.openai_model,
        messages=[
            {
                "role": "system",
                "content": (
                    "You are an expert resume analyst. "
                    "Extract structured claims from resumes. Return only valid JSON."
                ),
            },
            {"role": "user", "content": PARSE_PROMPT.format(resume_text=resume_text)},
        ],
        response_format={"type": "json_object"},
        temperature=0.1,
        max_tokens=4000,
    )
    return response.choices[0].message.content or "{}"


async def parse_resume(content: bytes, filename: str) -> ParsedResume:
    """
    Full pipeline: bytes → text extraction → async gpt-4o extraction → ParsedResume.
    Falls back to a 'scanned PDF' warning if text is too short.
    Falls back to a structured mock parsed resume if the Azure OpenAI API call fails.
    """
    logger.info("Resume Parser: extracting text from '%s'", filename)
    raw_text = extract_text(content, filename)

    if len(raw_text.strip()) < 100:
        raise ValueError(
            "Extracted resume text is too short — this may be a scanned image PDF. "
            "Please use a text-based PDF or DOCX."
        )

    try:
        logger.info("Resume Parser: calling gpt-4o to extract structured claims")
        data = _parse(await _call_parse(raw_text))

        claims = []
        for c in data.get("claims", []):
            if not c.get("claim_id"):
                c["claim_id"] = str(uuid.uuid4())
            claims.append(ResumeClaim(**c))

        return ParsedResume(
            candidate_name=data.get("candidate_name", "Unknown"),
            email=data.get("email"),
            total_experience_years=float(data.get("total_experience_years", 0)),
            education=data.get("education", []),
            skills=data.get("skills", []),
            claims=claims,
            raw_sections=data.get("raw_sections", {}),
        )
    except Exception as e:
        logger.error("Resume Parser: Azure OpenAI call failed (%s).", e)
        raise e

