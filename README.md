# Interview Copilot

**Interview Copilot** is a unified enterprise technical assessment platform that gives hiring teams two distinct ways to evaluate candidates:
1. **AI Interview Mode** — A fully autonomous, voice-driven AI that conducts the interview, asks follow-up questions, and generates a scorecard.
2. **Human Interview Mode** — A LiveKit-powered WebRTC video room where a recruiter leads the interview while an AI "Copilot" listens in real-time, suggests follow-up questions, validates resume claims, and generates an evidence-backed scorecard.

This application unifies real-time WebSockets, WebRTC video, and asynchronous LLM pipelines into a single Next.js monolith.

---

## Core Capabilities

### Dual Interview Engines
- **Autonomous AI Mode:** Generate an interview plan from a job description and share a candidate invite. The Groq relay transcribes each spoken answer and uses the interview plan and conversation to choose a follow-up or advance. The browser speaks the interviewer turns and displays captions.
- **Human Copilot Mode:** Uses LiveKit for peer-to-peer video and Deepgram for real-time speech-to-text. The Python FastAPI backend analyzes the live transcript and whispers 3 ranked follow-up suggestions to the interviewer on demand.

### Technical Assessment Sandbox
- **Live Coding (Monaco):** In-browser VS Code environment with paste-blocking and tab-monitoring anti-cheat systems.
- **System Design (Excalidraw):** Real-time whiteboard canvas for architecture diagrams.

### LLM Intelligence Pipelines
- **JD Analyzer:** 2-pass extraction and validation engine that converts unstructured Job Descriptions into strict evaluation rubrics.
- **Resume Claim Graph:** Parses PDF resumes into an array of verifiable claims (with confidence scores and evidence flags).
- **Evidence-Based Scoring:** At the end of a human session, evaluates the transcript across 5 segments (Technical Depth, Project Ownership, Problem Solving, Claim Validation, Communication) and cites specific quotes as evidence.

---

## Architecture & Tech Stack

| Component | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend & API Gateway** | Next.js 14, Tailwind CSS | Unified recruiter dashboard, candidate UI, and API routing. |
| **Database & Auth** | Supabase (PostgreSQL), Prisma | Strict Row Level Security (RLS), multi-tenant isolation, auth. |
| **AI Voice Engine** | Node.js, `ws` | Handles ultra-low latency WebSocket audio streaming for AI mode. |
| **Human Copilot Engine** | Python FastAPI, SQLAlchemy | Asynchronous LLM processing, transcript ingestion, LiveKit auth. |
| **Video Infrastructure** | LiveKit (WebRTC SFU) | Production-grade video/audio routing for human interviews. |
| **LLM Provider** | OpenAI (GPT-4o, Realtime API) | Drives conversational logic, scoring, and copilot suggestions. |

---

## Local Development Setup

When you pull this repository for the first time, follow these steps to initialize your local environment.

### AI interview quick start

1. Start Docker Desktop and run `supabase start` from this directory.
2. For a Groq setup, set `OPENAI_API_KEY` to a Groq key and `OPENAI_BASE_URL` to `https://api.groq.com/openai/v1` in `.env.local`. The web app uses these credentials for question generation and reports. The relay can use a separate `GROQ_API_KEY`.
3. Run `npm run dev` and `npm run dev:interview-voice` in separate terminals. The launcher selects Groq when the configured endpoint is Groq. Set `NEXT_PUBLIC_OPENAI_VOICE_RELAY_URL=ws://localhost:8767` and `NEXT_PUBLIC_VOICE_RELAY_PRIMARY=openai` for the local relay.
4. Open **Interviews → Create Interview → AI Generator**. Paste a job description or attach a JD PDF, generate and review the plan, publish it, then send a candidate invite. New voice interviews enable integrity monitoring by default. Candidates receive two warnings and the session closes on the third detected departure.
5. Open the interview's **Results** tab to review the transcript, evaluation and verified quotes.

Manual quick launch requires a UUID in the `Idempotency-Key` header. Reuse it for retries of the same launch, and use a new UUID for a new interview.

For AI report recovery, schedule an authenticated GET to `/api/voice/retry-reports` using `Authorization: Bearer <CRON_SECRET>`. Run it every minute when the hosting plan supports that cadence. Apply the Supabase migrations before enabling the scheduler.

For hosted human interviews, set `MEET_FRONTEND_ORIGIN` to the public HTTPS Meet origin, `MEET_INTERNAL_API_URL` to its HTTPS API URL, and `MEET_BRIDGE_ORIGIN` to the Antifirm origin. Use subdomains of the same site for Antifirm and Meet, and set the same `MEET_SHARED_COOKIE_DOMAIN` on both backends so the embedded host can receive the Meet session. Use a dedicated parent domain for the platform. Set `VITE_INTERVIEW_PLATFORM_ORIGIN` on the Meet frontend and `INTERVIEW_DASHBOARD_CALLBACK_URL` on the Meet report worker.

The hosted relay requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to enforce voice turn quotas and organization leases. The defaults are 300 model turns per interview owner per day and four active voice interviews per organization.

Deployments need HTTPS for the microphone and a reachable WSS URL for the relay. Configure the browser origin in `GROQ_VOICE_ALLOWED_ORIGINS` and use the same `VOICE_RELAY_SECRET` in the app and relay.

### 1. Prerequisites
- **Node.js** (v18+)
- **Python** (v3.10+)
- **Docker Desktop** (Required for local Supabase)
- **Supabase CLI** (`npm install -g supabase`)

### 2. Environment Variables
You must configure environment variables for both the Next.js hub and the FastAPI backend. **Do not commit `.env` files.**

1. **Next.js & Voice Relay:**
   - Copy `AI_MODE/.env.example` to `AI_MODE/.env.local`.
   - Fill in your `OPENAI_API_KEY`, TTS provider keys, and Supabase connection details.
2. **FastAPI Backend:**
   - Copy `Interviewer/backend/.env.example` to `Interviewer/backend/.env`.
   - Fill in your `OPENAI_API_KEY` and `LIVEKIT_URL` / `LIVEKIT_API_KEY` / `LIVEKIT_API_SECRET`.

### 3. Database Initialization
Start the local Supabase stack and apply the migrations:
```bash
cd AI_MODE
npx supabase start
```
*(Note: Migration `001_initial_schema.sql` is a squashed one-time schema for fresh databases. Do not run it on an existing production environment).*

### 4. Install Dependencies
Install packages for both engines:
```bash
# Frontend & Node Relay
cd AI_MODE
npm install

# Python FastAPI Backend
cd Interviewer/backend
python -m venv venv
source venv/Scripts/activate  # On Windows
pip install -r requirements.txt
```

### 5. Start the Platform
We provide a unified startup script for Windows users.
Double click the `start-all.bat` file in the root `AI_MODE` directory (or run it via PowerShell).

This script will verify Docker is running, boot Supabase, and launch 3 separate terminals:
1. Next.js App Router (`http://localhost:3000`)
2. Node.js Voice Relay (`ws://localhost:8767`)
3. FastAPI Backend (`http://localhost:8000`)

---

## Production Deployment Notes

- **Database:** Supabase must have RLS explicitly enabled on all tables in production.
- **CORS:** Ensure `main.py` in FastAPI strictly allows only your production Next.js origin.
- **Voice Relay (Cloud Run):** The Node.js WebSocket relay *must* be deployed with `--min-instances 1`. Cold starts on GCP Cloud Run will cause live audio WebSocket connections to drop intermittently.
- **Recordings:** Ensure the FastAPI `GCP_PROJECT_ID` and `GCS_BUCKET_NAME` are configured and service accounts have `Storage Object Admin` roles to save video recordings.
