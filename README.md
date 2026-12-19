<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./public/antifirm-wordmark.svg">
    <img src="./public/antifirm-email.png" width="235" alt="Antifirm">
  </picture>
</p>

<h1 align="center">Interview Copilot</h1>

<p align="center">AI voice interviews, private follow-ups for live interviewers, and a practice workspace for candidates.</p>

<p align="center">
  <a href="https://intcopilot.vercel.app">Open Antifirm</a> ·
  <a href="./docs/local-development.md">Run locally</a> ·
  <a href="./docs/architecture.md">Architecture</a> ·
  <a href="./CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/YATIN-K8/Interview-copilot/actions/workflows/ci.yml"><img alt="CI on main" src="https://github.com/YATIN-K8/Interview-copilot/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="./LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-173ca6"></a>
</p>

## What does Antifirm do?

Antifirm turns a job description and an optional résumé into an interview plan. During a human-led video call, the copilot uses the job requirements and the candidate’s latest answer to suggest follow-ups **only the interviewer can see**.

> **Candidate** — “We cut inference costs by batching requests.”
>
> **Private suggestion for the interviewer** — “How did you keep the slowest requests within your latency target as batch sizes grew?”

The interviewer decides what to ask next. Teams can also run an AI-led voice interview. Both workflows lead to a report where a reviewer can compare ratings with the transcript and see what still needs checking.

| Workflow | Start here | What you can do |
| --- | --- | --- |
| AI interview | **Interviews → New Interview** | Add a job description and an optional résumé, review the generated plan, then share a candidate invite. The AI interviewer can probe an answer or move to the next topic. |
| Human interview | **Dashboard → Human interview** | Set up a role, open a video room, review the live transcript and select private follow-ups. Room access depends on the deployment. |
| Candidate practice | **Practice → Questions** | Choose a topic, bookmark a question, practice an answer and revisit feedback in History. Coding exercises use an isolated execution service. |

**Trying the hosted app?** [Continue as a guest](https://intcopilot.vercel.app/login) and use fictional details. The default guest interview lasts up to five minutes. After the session, reopen the report from the dashboard to review the results.

## Explore the project

The web app uses **Next.js, TypeScript and Supabase**. A Node.js relay handles voice sessions, Meet and LiveKit handle video, and Judge0 runs coding submissions. See the [architecture guide](./docs/architecture.md) for service boundaries and entry points.

```mermaid
flowchart LR
    A[Job description and résumé] --> B[Interview plan]
    B --> C[AI voice interview]
    B --> D[Human video interview]
    C --> E[Transcript]
    D --> E
    E --> F[Scorecard and evidence]
    P[Practice library] --> Q[Mock interview]
    P --> R[Coding exercise]
    Q --> S[Personal feedback]
    R --> S
```

The [practice bank](./prisma/seeds) contains **762 questions** across four areas. The [practice guide](./docs/practice-workspace.md) explains how to add an exercise and verify it in Judge0.

| Technical | Coding | System design | Behavioral |
| ---: | ---: | ---: | ---: |
| 455 | 149 | 83 | 75 |

## Run locally

Use Node.js 24, npm and Docker. You can explore the dashboard without running Meet or Judge0.

```sh
git clone https://github.com/YATIN-K8/Interview-copilot.git
cd Interview-copilot
npm ci
npx supabase start
```

Continue with [step 2 of local setup](./docs/local-development.md#2-configure-a-local-environment) to configure the database and authentication, then run `npm run dev`.

| I want to… | Start with |
| --- | --- |
| Run a first session | [Local setup and smoke test](./docs/local-development.md) |
| Trace a request across services | [Architecture and source map](./docs/architecture.md) |
| Add a coding exercise | [Practice, fixtures and verification](./docs/practice-workspace.md) |
| Configure a personal provider | [API keys and LiteLLM](./docs/personal-ai.md) |
| Diagnose a missing report | [Interview operations](./docs/interview-operations.md) |
| Review or submit a change | [Contributing](./CONTRIBUTING.md) · [CI workflow](./.github/workflows/ci.yml) |
| Report a security issue | [Private reporting instructions](./SECURITY.md) |

## Privacy and attribution

Treat résumés, recordings, transcripts, reports and invite links as private. Use synthetic examples in issues and tests. Model-generated assessments can miss context or misread a transcript. Review the underlying answers before making a hiring decision.

Antifirm builds on [Aural](https://github.com/1146345502/aural-oss). See the [MIT license](./LICENSE) and the notices for [practice content](./public/licenses/practice.txt), [Kokoro](./public/kvoice/LICENSE.txt), the [editor](./practice%20demo/public/editor-license.txt) and [icons](./practice%20demo/public/icons-license.txt).
