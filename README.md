# Interview Copilot

**Interview Copilot** is an AI-powered hiring and interview platform that helps recruiters and hiring teams conduct, manage, and evaluate candidate interviews. It combines two interview modes - a fully autonomous AI interviewer and a human-led interview with a live AI copilot - into a single web application, along with tools for job description analysis, resume parsing, candidate scoring, and evidence-based evaluation.

---

## Table of Contents

- [What It Does](#what-it-does)
- [How It Works](#how-it-works)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
  - [1. Clone the Repository](#1-clone-the-repository)
  - [2. Configure Environment Variables](#2-configure-environment-variables)
  - [3. Install Dependencies](#3-install-dependencies)
  - [4. Set Up the Database](#4-set-up-the-database)
  - [5. Start the Application](#5-start-the-application)
- [Available Commands](#available-commands)
- [Testing](#testing)
- [API Endpoints](#api-endpoints)
- [Contributing](#contributing)
- [License](#license)

---

## What It Does

Interview Copilot solves the problem of unstructured, inconsistent hiring. It provides hiring teams with a structured, AI-assisted workflow from job posting to candidate evaluation.

### Core Features

**1. Job Description Analysis**
Upload or paste a job description, and the platform's JD Analyzer extracts key requirements, skills, and evaluation criteria. It produces a structured rubric that is used downstream for candidate scoring and interview question generation.

**2. Resume Intelligence**
Upload candidate resumes (PDF or DOCX). The platform parses them into structured data, extracts verifiable claims, scores candidates against the job description, and generates compatibility reports.

**3. AI Interview Mode**
A fully autonomous voice-driven AI interviewer. The candidate joins a session and the AI conducts the entire interview - asking questions, probing with follow-ups based on configurable depth (Light / Moderate / Deep), and generating a scorecard at the end. Powered by OpenAI's Realtime API over WebSockets for sub-500ms conversational latency.

**4. Human Interview Mode (Copilot)**
A recruiter-led video interview (via LiveKit WebRTC) where an AI copilot listens to the conversation in real-time. While the human interviewer is speaking with the candidate, the copilot:
- Analyzes the live transcript
- Suggests ranked follow-up questions on demand
- Validates resume claims against what the candidate says
- Generates an evidence-backed scorecard citing specific quotes

**5. Live Coding & System Design**
During interviews, candidates can be assessed on:
- **Live Coding**: An in-browser Monaco (VS Code) editor with anti-cheat safeguards (paste-blocking, tab-monitoring).
- **System Design**: A real-time Excalidraw whiteboard for architecture diagrams.

**6. Practice Mode**
Candidates can practice before their interview with guided sessions, voice coaching, answer targets, a delivery timeline, and a rich-text editor. Strong answers can be bookmarked to a personal Answer Bank.

**7. Dashboard & Analytics**
Recruiters see a dashboard with project summaries, candidate profiles, interview results, scores, and evidence-based evaluation across five segments: Technical Depth, Project Ownership, Problem Solving, Claim Validation, and Communication.

---

## How It Works

The platform is made up of four services that run together locally:

```
+--------------------------------------------------------------------------+
|                              Browser                                     |
|                                                                          |
|   Login/Register -> Dashboard -> Create Project -> Upload JD & Resumes   |
|         -> Start AI Interview (voice) or Human Interview (video)         |
|         -> View Scores & Reports                                         |
+--------+-----------------+---------------------+------------------------+
         |                 |                     |
    +----v----+       +----v-----+         +-----v----+
    | Next.js |       |  Voice   |         | FastAPI  |
    | Web App |       |  Relay   |         | Backend  |
    |         |       | (Node.js)|         | (Python) |
    | Auth,   |       |          |         |          |
    | UI,     |       | AI voice |         | JD parse,|
    | tRPC    |       | interview|         | Resume,  |
    | API     |       | streaming|         | Copilot, |
    |         |       |          |         | Scoring  |
    | :3000   |       | :8767    |         | :8000    |
    +----+----+       +----------+         +----+-----+
         |                                      |
         +--------------+-----------------------+
                        |
                 +------v------+
                 |  Supabase   |
                 | (PostgreSQL |
                 |  + Auth)    |
                 |  :64321     |
                 +-------------+
```

**User Flow:**
1. Recruiter signs up and logs in
2. Creates a Project (e.g., "Backend Engineer Hiring Q3")
3. Uploads a Job Description -> Platform analyzes it and creates an evaluation rubric
4. Adds candidates and uploads their resumes -> Platform scores resume-JD match
5. Starts an interview:
   - **AI Mode**: Candidate joins a voice session. The AI interviews them automatically.
   - **Human Mode**: Recruiter and candidate join a video call. The AI copilot assists the recruiter in real-time.
6. After the interview, the platform generates an evidence-based scorecard with specific transcript citations.

---

## Tech Stack

| Component | Technology | Role |
| :--- | :--- | :--- |
| **Web Application** | Next.js 14 (App Router), Tailwind CSS, Radix UI | Frontend UI, authentication flow, tRPC API layer |
| **Database & Auth** | Supabase (PostgreSQL + GoTrue Auth) | User accounts, data storage, Row Level Security |
| **Voice Relay** | Node.js, WebSocket (`ws`), TypeScript | Real-time audio streaming for AI interview mode |
| **Backend API** | Python FastAPI, SQLAlchemy, asyncpg | JD analysis, resume parsing, copilot logic, scoring |
| **Video Calls** | LiveKit (WebRTC SFU) | Real-time video/audio for human interviews |
| **AI / LLM** | OpenAI GPT-4o, Realtime API | Conversation, question generation, scoring, copilot suggestions |
| **Code Editor** | Monaco Editor | In-browser live coding assessments |
| **Whiteboard** | Excalidraw | System design assessments |

---

## Project Structure

```
|-- src/                          # Next.js web application
|   |-- app/
|   |   |-- (auth)/               # Login, register, signup pages
|   |   |-- (dashboard)/          # Recruiter dashboard
|   |   |   |-- candidates/       # Candidate management
|   |   |   |-- dashboard/        # Overview & analytics
|   |   |   |-- human-interview/  # Human interview management
|   |   |   |-- interviews/       # Interview sessions
|   |   |   |-- organizations/    # Org & team management
|   |   |   |-- practices/        # Practice sessions
|   |   |   |-- projects/         # Project (hiring role) management
|   |   |   |-- questions/        # Question bank
|   |   |   +-- settings/         # User & app settings
|   |   |-- api/                  # Next.js API routes
|   |   |-- human-interview/      # Candidate-facing human interview view
|   |   |-- interview/            # Candidate-facing AI interview view
|   |   +-- practice/             # Candidate-facing practice mode
|   |-- components/               # React components (UI, interview, auth, etc.)
|   |-- hooks/                    # Custom React hooks
|   |-- lib/                      # Utilities, Supabase client, helpers
|   +-- server/                   # tRPC server-side routers
|
|-- server/                       # Node.js Voice Relay
|   |-- openai-voice-relay.ts     # OpenAI Realtime API relay server
|   |-- voice-relay.ts            # Volcengine/Doubao voice relay (alternate)
|   |-- relay-llm.ts              # LLM provider abstraction
|   +-- voice-relay-prompts.ts    # AI interviewer system prompts
|
|-- backend/                      # Python FastAPI Backend
|   |-- app/
|   |   |-- main.py               # FastAPI entry point
|   |   |-- config.py             # Settings (via Pydantic)
|   |   |-- db.py                 # Database connection
|   |   |-- routers/              # API endpoints (JD, resume, interview, etc.)
|   |   |-- services/             # Business logic (parsing, scoring, copilot)
|   |   |-- models/               # SQLAlchemy ORM models
|   |   +-- schemas/              # Pydantic request/response schemas
|   |-- Dockerfile                # Container image for deployment
|   +-- requirements.txt          # Python dependencies
|
|-- supabase/                     # Database config & migrations
|   |-- config.toml               # Local Supabase stack configuration
|   +-- migrations/               # SQL schema migrations
|
|-- tests/                        # Unit & integration tests (34 files)
|-- .env.example                  # Environment variable template (frontend)
|-- backend/.env.example          # Environment variable template (backend)
|-- start-all.bat                 # One-click full startup (Windows)
|-- start.bat                     # Quick startup - web + voice only (Windows)
+-- package.json                  # Node.js dependencies & scripts
```

---

## Prerequisites

| Requirement | Version | Why |
| :--- | :--- | :--- |
| **Node.js** | v18+ | Runs the Next.js app and voice relay |
| **Python** | v3.10+ | Runs the FastAPI backend |
| **Docker Desktop** | Latest | Runs the local Supabase stack (Postgres, Auth, Storage) |
| **Supabase CLI** | Latest | Manages database migrations |

Install the Supabase CLI:
```bash
npm install -g supabase
```

---

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/YATIN-K8/Interview-copilot.git
cd Interview-copilot
```

### 2. Configure Environment Variables

The application needs two `.env` files - one for the frontend/voice relay and one for the backend. **Do not commit these files.**

#### Frontend & Voice Relay

```bash
# Copy to .env (used by Next.js dev server and voice relay)
cp .env.example .env
```

Edit `.env` and fill in:

| Variable | What it is | Required? |
| :--- | :--- | :--- |
| `OPENAI_API_KEY` | Your OpenAI API key (for GPT-4o and Realtime API). Also accepts Groq-compatible keys — set `OPENAI_BASE_URL` accordingly. | Yes |
| `OPENAI_BASE_URL` | Override the OpenAI base URL (e.g. `https://api.groq.com/openai/v1` for Groq) | Optional |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase API URL - auto-generated when you run `supabase start` | Yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key - auto-generated | Yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key - auto-generated | Yes |
| `DATABASE_URL` | Postgres connection string (default: `postgresql://postgres:postgres@127.0.0.1:64332/postgres`) | Yes |
| `LIVEKIT_URL` | LiveKit Cloud URL (for human video interviews) | For Human Mode |
| `LIVEKIT_API_KEY` | LiveKit API key | For Human Mode |
| `LIVEKIT_API_SECRET` | LiveKit API secret | For Human Mode |
| `GEMINI_API_KEY` | Google Gemini key (optional relay LLM fallback) | Optional |

> **Tip:** When you run `npx supabase start`, it prints all the Supabase keys. Copy them into your `.env`.

#### FastAPI Backend

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` and fill in:

| Variable | What it is | Required? |
| :--- | :--- | :--- |
| `OPENAI_API_KEY` | Your OpenAI API key | Yes |
| `DATABASE_URL` | Postgres connection string (asyncpg format) | Yes |
| `SECRET_KEY` | JWT signing secret - use a strong random value | Yes |
| `LIVEKIT_URL` | LiveKit Cloud URL | For Human Mode |
| `LIVEKIT_API_KEY` | LiveKit API key | For Human Mode |
| `LIVEKIT_API_SECRET` | LiveKit API secret | For Human Mode |

### 3. Install Dependencies

**Frontend & Voice Relay:**
```bash
npm install
```

**FastAPI Backend:**
```bash
cd backend
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
cd ..
```

### 4. Set Up the Database

Make sure Docker Desktop is running, then start the local Supabase stack:

```bash
npx supabase start
```

This pulls the required Docker images, starts PostgreSQL + Auth + Storage, and runs all SQL migrations from `supabase/migrations/`. It will print your local API keys - copy them into `.env.local`.

> **Note:** Migration `001_initial_schema.sql` is a squashed schema for fresh databases. Don't run it on an existing database.

Optionally seed with demo data:
```bash
node seed-demo.js
```

### 5. Start the Application

#### Option A: One-Click Start (Windows)

```bash
.\start-all.bat
```

This automatically starts all four services, waits for them to boot, and opens the app in your browser.

#### Option B: Start Each Service Manually (All Platforms)

Open three terminals:

**Terminal 1 - Web Application:**
```bash
npm run dev
```

**Terminal 2 - Voice Relay:**
```bash
npm run dev:openai-voice
```

**Terminal 3 - FastAPI Backend:**
```bash
cd backend
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS / Linux
uvicorn app.main:app --reload --port 8000
```

### After Starting

| Service | URL |
| :--- | :--- |
| **Web App** | http://localhost:3000 |
| **Supabase Studio** (DB admin) | http://127.0.0.1:64323 |
| **FastAPI Swagger Docs** | http://localhost:8000/docs |
| **Voice Relay** | ws://localhost:8767 |

---

## Available Commands

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start the Next.js dev server |
| `npm run dev:openai-voice` | Start the OpenAI voice relay |
| `npm run dev:voice` | Start the Volcengine/Doubao voice relay (alternate) |
| `npm run build` | Build the production Next.js bundle |
| `npm run start` | Run the production server |
| `npm run lint` | Run ESLint |
| `npm run test:web` | Run unit tests |
| `npm run test:functional` | Run functional integration tests |
| `npm run db:types` | Regenerate TypeScript types from the Supabase schema |
| `npx supabase start` | Start the local Supabase stack |
| `npx supabase stop` | Stop the local Supabase stack |
| `npx supabase db reset` | Reset the database and re-run all migrations |

---

## Testing

**Unit tests** (32+ tests covering voice relay, scoring, auth, session lifecycle, etc.):
```bash
npm run test:web
```

**Functional tests** (integration tests, run sequentially):
```bash
npm run test:functional
```

**End-to-end tests** (Playwright):
```bash
node e2e_test.js
```

---

## API Endpoints

### Next.js Routes (port 3000)

| Route | Description |
| :--- | :--- |
| `/api/auth/*` | Authentication (login, register, OTP verification) |
| `/api/ai/*` | AI question generation and scoring |
| `/api/session/*` | Interview session lifecycle |
| `/api/prep/*` | Practice mode and suggested answers |
| `/api/voice/*` | Voice recording save and retrieval |
| `/api/interviewer/*` | Proxy to the FastAPI backend |
| `/api/trpc/*` | tRPC endpoint for typesafe queries |

### FastAPI Routes (port 8000)

| Route | Description |
| :--- | :--- |
| `POST /api/v1/jd/analyze` | Analyze a job description and create evaluation rubric |
| `POST /api/v1/jd/parse-file` | Parse an uploaded JD document |
| `/api/v1/jd/projects/*` | Create and manage hiring projects and roles |
| `POST /api/v1/resume/candidates` | Register a new candidate |
| `POST /api/v1/resume/candidates/{id}/upload` | Upload and parse a candidate's resume |
| `POST /api/v1/resume/candidates/{id}/score` | Score resume against the job description |
| `POST /api/v1/resume/candidates/{id}/verify` | Verify candidate resume claims |
| `GET /api/v1/resume/candidates/{id}/report` | Generate a compatibility report |
| `POST /api/v1/interview/start` | Start an interview session |
| `POST /api/v1/interview/quick-launch` | Quick-launch an interview |
| `POST /api/v1/interview/{id}/copilot/suggest` | Get AI copilot follow-up suggestions |
| `POST /api/v1/interview/{id}/flag` | Flag an answer during interview |
| `POST /api/v1/interview/{id}/complete` | Complete an interview and generate scorecard |
| `POST /api/v1/meeting/token` | Generate a LiveKit video meeting token |
| `GET /api/v1/dashboard/projects/{id}/summary` | Project-level analytics summary |
| `GET /api/v1/dashboard/candidates/{id}/full` | Full candidate profile with scores |

> **Interactive docs**: Visit http://localhost:8000/docs while the backend is running.

---

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Security

See [SECURITY.md](SECURITY.md) to report vulnerabilities.

## License

MIT - see [LICENSE](LICENSE).
