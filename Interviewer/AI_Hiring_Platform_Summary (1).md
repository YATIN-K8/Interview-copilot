# AI-Assisted Talent Intelligence & Interview Copilot Platform
## Design Summary

---

## 1. Concept

An AI-assisted hiring platform where companies post project-based roles, AI helps evaluate candidate resumes against job descriptions with **evidence-based matching** (not simple keyword/embedding similarity), and AI acts as a **copilot** during human-led video interviews — suggesting follow-up questions, extracting evidence, and producing an explainable evaluation. The human recruiter/interviewer always makes the final hiring decision; AI supports with analysis, not verdicts.

---

## 2. End-to-End Workflow

```
Company creates Project → Defines Roles → Uploads JD
   → AI JD Analyzer (extracts skills, experience, must-haves, nice-to-haves, role-category)
   → Candidate Intake (not application-based; sourcing mechanism to be finalized —
       see Section 8) → Resume Parsing
   → Candidate Evidence Verification (LinkedIn/Naukri, where permitted)
   → Resume ↔ JD Matching → Recruiter Shortlisting Dashboard
   → AI-Assisted Human Interview (live transcript + copilot follow-ups)
   → Evidence-Based Interview Evaluation
   → Final Recruiter Dashboard → Human Hiring Decision
```

---

## 3. Core Modules

1. **Project & Workforce Planning** – company defines roles, headcount, and required skills; JD converted into structured hiring criteria via a two-pass LLM extraction (extract → validate-against-source, so the analyzer doesn't hallucinate a requirement never in the JD): JSON rubric with must-have, preferred, min. experience, domain, and a **role-category tag** (e.g., technical / business / hybrid) that later drives which segments are marked primary in Interview Scoring (Module 5) and which scenario/question bank the Copilot pulls from (Module 4).
2. **Resume Intelligence (Evidence-Based, not similarity-based)** – Candidate Fit Score combines:
   - Skill Evidence (25%)
   - Project Relevance (20%)
   - Experience Relevance (25%)
   - Career Consistency (10%)
   - Education/Certification (10%)
   - External Profile Consistency (10%)
   - Every claim in a resume (e.g., "built YOLOv8 system") is checked for supporting evidence (dataset, metrics, deployment details) rather than just keyword presence.
   - **Weights are customizable per role**, set when the JD/rubric is created (Module 1), and must sum to 100%. A role requiring experienced hires can weight Experience Relevance and Career Consistency higher; a role open to new graduates can lower Career Consistency (limited career history to assess) and weight Skill Evidence and Education/Certification higher instead.
   - **This is the only resume-stage score.** It is computed once at shortlisting and is not recalculated after the interview. Post-interview, the recruiter works from this Fit Score, the five segment scores (Module 5), and any interviewer flags together, rather than one blended number.
3. **Candidate Profile Verification** – Cross-checks resume claims against permitted external sources (LinkedIn, GitHub, portfolio, Naukri Resdex for recruiters). Must respect platform terms of service and licensing — no unauthorized scraping. Discrepancies are flagged as "needs verification," not treated as dishonesty.
   - **Current scope:** Direct LinkedIn/Naukri API integration (OAuth, Resdex recruiter-seat access) is deferred — not needed to prove the workflow. Since resumes now come from **recruiter sourcing** (Module 1's rubric-driven database search) rather than candidate applications, the resume itself is already tied to an existing LinkedIn/Naukri profile the recruiter found it on — reducing, but not removing, the need for separate verification. Verification here focuses on claims the sourced resume can't confirm on its own (e.g., project specifics, GitHub evidence), with the live interviewer flag (Module 4) serving as the remaining verification signal. Full external-source API integration is a later build item.
4. **AI-Assisted Video Interview** – Human interviewer conducts the interview; AI listens via live transcript and privately suggests 3 ranked follow-up questions with reasoning (e.g., "candidate mentioned YOLO but didn't explain model selection"). Interviewer chooses whether to ask them.
   - **Interviewer Flag (per question)** – Alongside the follow-up suggestions, the interviewer has a "Flag this answer" control for each question, tagged with a reason: *Suspected external assistance / Contradicts resume / Inconsistent with claimed seniority / Other*. Captured live (no need to recall later), timestamped, and stored with a snapshot of the transcript at that point. This is human-sourced evidence, not an AI verdict — it never auto-penalizes; it surfaces alongside other evidence at the final decision stage (Module 6).
5. **Interview Scoring Engine** – Rubric-based, explainable scoring across **5 segments**, each backed by specific evidence from the transcript:

   | # | Segment | Draws From | Notes |
   |---|---|---|---|
   | 1 | **Technical / Domain Knowledge** | Common Core + Adaptive Depth | Concepts, trade-offs, "why" not just "what" |
   | 2 | **Project Depth & Ownership** | Resume Validation | Merged: depth on their claimed work + whether it was actually theirs to build |
   | 3 | **Problem Solving** | Scenario | Live reasoning on a new, role-appropriate problem (technical scenario or business case, depending on role category) |
   | 4 | **Claim Validation** | Resume Validation + live Interviewer Flags | Whether evidence gathered supports or contradicts specific resume claims; absorbs interviewer flags as supporting evidence, not just AI-detected contradiction |
   | 5 | **Communication** | All sections | Clarity of explanation — never tone, accent, or confidence |

   Explicitly avoids scoring facial expression, tone, accent, or nervousness due to fairness/reliability concerns.
   - **JD Relevance functions as a weighting lens, not a scored segment.** It is absorbed into the JD Analyzer's role-category tagging (Module 1), which marks which of the five segments are **primary** for a given role (e.g., a Sales role tags Communication and Problem Solving as primary; an ML Engineer role tags Technical Knowledge and Project Depth & Ownership as primary). This is shown as visual emphasis on the dashboard, not a numeric weight — the recruiter still does the actual weighing.
   - **Same 5 segments across every role/domain.** Only three things change per role: (a) the scenario/question bank content behind Problem Solving (coding problem vs. case study), (b) what counts as evidence for Claim Validation (code/GitHub vs. verbal probing of a business claim), and (c) which segments are tagged primary. The Scoring Engine, dashboard, and cross-candidate comparison logic never change per role.
   - **Segment-wise, not aggregated.** The AI computes and shows a score per segment — it does **not** collapse these into a single overall interview number. The interviewer/recruiter reviews the breakdown (with evidence) and makes the hire/no-hire judgment themselves. This avoids the AI's score being rubber-stamped, and avoids baking one universal weighting formula into every role.
6. **Dashboard** – Hiring funnel visualization (Applied → Screened → Shortlisted → Interviewed → Selected), candidate ranking table, and per-candidate detail view (resume summary, JD match breakdown, evidence matrix, timeline, interview recording/transcript, segment-wise AI evaluation, interviewer flags, recruiter notes). Interviewer flags appear in the same evidence matrix as resume-stage verification flags — both are "does this candidate's story hold together" signals, just sourced at different times.
7. **Claim-to-Evidence Graph** (key differentiator) – Each resume claim (e.g., "3 years PyTorch") is linked to supporting evidence from resume, projects, external profiles, and interview answers, producing a confidence percentage that updates as more evidence is gathered.

---

## 4. Recommended Architecture

```
Frontend: React + TypeScript
Backend: FastAPI
  ├── Authentication, Project, Candidate, Resume Analysis,
  │   Matching, Interview, Evaluation services
Database: PostgreSQL (Projects, Jobs, Candidates, Applications,
          Skills, Interviews, Questions, Responses, Scores)
AI Layer: Resume Parser, JD Analyzer, Embedding Model,
          Evidence Extraction, RAG Knowledge Base,
          Interview Copilot, Transcript Analyzer,
          Scoring Explanation Engine
Storage: Resume files, video recordings, audio, transcripts
```

**Matching formula:**
`Final Fit = Structured skill matching + Semantic similarity + Experience relevance + Project evidence` (not resume embedding similarity alone, since that's easy to manipulate). Weights per component are configurable per role (Module 2).

**Suggested build phases:**
1. JD parser + resume parser + hybrid ranking dashboard
2. Evidence verification and inconsistency analysis
3. Video interview, transcription, live follow-up copilot
4. Evaluation analytics and org-wide talent intelligence

---

## 5. How Follow-Up Questions Are Generated

- Uses an **LLM** (hosted API or local model) fed a structured context: JD requirements, resume claims, external evidence, previous questions, latest candidate answer, and unverified skills.
- LLM returns structured JSON (question, reason, skill tested, priority); top 3 filtered/ranked and shown privately to the interviewer.
- **API key handling:** Key lives only in backend `.env` (never in frontend/React); backend exposes an internal endpoint (`/api/v1/copilot/suggestions`) that the frontend calls. Recommended abstraction: `QuestionGenerationProvider` with `HostedLLMProvider`, `LocalLLMProvider`, and `MockProvider` implementations.
- Best practice: combine LLM-generated contextual follow-ups with a **predefined question bank** per skill for stability and fallback.

**Question flow:**
```
HR asks question → Candidate answers → Speech-to-Text → Answer Analyzer
 → Extract claims/evidence/gaps/contradictions → Question Generator
 → Rank → Show top 3 to interviewer
```

Questions are categorized as: Clarification, Technical Depth, Evidence, Scenario, Contradiction, Project Ownership, Failure Analysis — forming a dynamic question tree rather than a fixed questionnaire.

---

## 6. Interview Structure for Fair Comparison

To keep candidates comparable despite adaptive questioning:
```
Section 1: Common Core (same competencies for all candidates)
Section 2: Resume Validation (claim-specific questions)
Section 3: Adaptive Technical Depth (difficulty based on answers)
Section 4: Scenario Problem (comparable role-relevant scenario)
```
Each question carries metadata (competency, difficulty, type, rubric ID) to support defensible cross-candidate comparison.

---

## 7. Key Risks & Failure Modes Identified

| Problem Area | Risk | Recommended Handling |
|---|---|---|
| Resume keyword stuffing | High | Evidence-based matching, not keyword count |
| External profile unavailable | Medium | Mark "not verified," not suspicious |
| Resume/profile disagreement | High | Neutral "requires verification" flag |
| Speech-to-text errors (technical terms) | High | Domain vocabulary + confidence thresholds |
| Very short candidate answers | High | Auto-trigger clarification follow-up |
| Long irrelevant answers | Medium | Topic relevance detection |
| LLM-hallucinated/ungrounded questions | High | Require evidence grounding before display |
| Duplicate follow-up questions | Medium | Semantic duplicate detection |
| Network/stream failure during interview | High | Local buffering, reconnect support |
| LLM API outage/rate limits | High | Fallback to predefined question bank |
| Prompt injection via resume/transcript text | High | Treat all candidate content as untrusted data, never instructions |
| Candidate using external AI during interview | Medium | Progressive, chained follow-up questions rather than behavioral detection |
| Inconsistent question difficulty across candidates | High | Common-core + adaptive structure with metadata |
| Recruiter bias overriding evidence | High | Separate AI evidence/rubric from human decision |
| Cost explosion (LLM call per transcript chunk) | High | Selective triggering, context compression |
| Manual verification not scalable (e.g. 1000 applicants) | Operational | Funnel: parse → eligibility → hybrid matching → shortlist top ~150 → targeted external verification only for finalists |

---


## 8. Scope and Open Items

For the current build, the following are out of scope for now: bias/compliance auditing, hire-outcome feedback loops, multi-tenant isolation, live latency targets, and candidate-facing recourse/appeal. These matter as the platform scales up, but do not block proving the workflow.

**Confirmed in scope:**
- Five-segment interview scoring shown to the interviewer, with role-category-driven primary-segment tagging (Module 5)
- Interviewer flag control, reason-tagged (Module 4)
- Candidate intake is not application-based (Section 2); the specific sourcing mechanism remains an open item (see below)

**Open items:**

1. **Where interviewer flags surface to the recruiter at the final decision stage** is not yet defined beyond appearing in the evidence matrix. This needs to be specified — whether flags are shown inline per question in the transcript view, or summarized as a count/list — since it affects how much context the recruiter has when weighing a flag.

2. **The resume intake mechanism.** Candidates will not be accepted via application, since an application-tailored resume is too easy to shape around a known JD. The leading direction is recruiter-driven sourcing — searching Naukri Resdex or LinkedIn Recruiter using the JD Analyzer's rubric (Module 1) and downloading the resume directly. This is not yet finalized: it is a manual, one-candidate-at-a-time process with no bulk automation or public API from either platform, and the trade-off between effort and resume quality has not been fully weighed. This needs to be settled before Resume Parsing (Module 2) can be built, since it determines what file formats and metadata arrive at that step.

---

## 9. Flow Diagram and Use Case Diagram

**End-to-end flow**

![Flow diagram of the AI hiring platform](flow_diagram.svg)

**Use case diagram**

![Use case diagram of the AI hiring platform](use_case_diagram.svg)

- Recruiter: defines the project and role, sources candidate resumes, views the shortlisting dashboard, and reviews evidence to make the final decision.
- Interviewer: conducts the interview and flags suspicious answers.
- AI system: computes the fit score, supports the interview as a live copilot, and scores the five interview segments.
- External source: supplies the sourced candidate resume (LinkedIn Recruiter / Naukri Resdex).

---

