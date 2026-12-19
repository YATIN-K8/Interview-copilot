# How Antifirm works

[Overview](../README.md) · [Run locally](local-development.md) · [Interview operations](interview-operations.md)

The dashboard, candidate pages and API routes share a Next.js 15 application built with React and TypeScript. The browser connects to a separate voice relay for AI interviews. Human interviews use Meet and LiveKit. Practice uses the web app and adds Judge0 for code execution.

```mermaid
flowchart TB
    Browser[Dashboard or candidate browser] --> Web[Next.js routes]
    Web --> DB[(Supabase and PostgreSQL)]
    Web --> Models[Model providers]
    Browser <-->|Audio and events| Relay[Node.js voice relay]
    Relay --> Models
    Web -->|Host handoff| Meet[Meet API]
    Browser <-->|Video and audio| Media[LiveKit]
    Meet --> Worker[Meet report worker]
    Worker -->|Report callback| Web
    Web -->|Coding submissions| Judge[Judge0]
```

## Trace an AI interview

| Step | Where to look | What to check |
| --- | --- | --- |
| Plan | [Interview generator](../src/app/api/ai/generate/route.ts) | The role, job description and optional résumé inform the proposed questions. |
| Connect | [Token route](../src/app/api/voice/token/route.ts) and [voice hook](../src/hooks/use-voice.ts) | The browser requests access before opening the audio connection. Check both the token response and the WebSocket connection. |
| Speak and listen | [Relay launcher](../server/start-interview-voice.ts), [Groq relay](../server/groq-voice-relay.ts) and [OpenAI relay](../server/openai-voice-relay.ts) | The launcher selects the relay. Transcription, question generation and speech playback are separate stages. A text reply can arrive before audio. The browser can use Kokoro for fallback speech. |
| Save | [Voice save route](../src/app/api/voice/save/route.ts) and [save logic](../src/app/api/voice/save/logic.ts) | Check the persisted final answer before investigating a missing or incomplete score. |
| Evaluate | [Summary generation](../src/app/api/voice/save/generate-summary.ts), [report generation](../src/lib/ai/generate-validated-report.ts) and [validation](../src/lib/ai/validated-report.ts) | Compare the report with the saved transcript. If generation failed, follow the [recovery steps](interview-operations.md). |

For latency measurements, record the end of speech, final transcript, first visible question and start of audible playback independently. A measurement ending at generated text cannot establish how long a candidate waited to hear a reply.

## Trace a human interview

1. The [Meet bridge](../src/lib/human-meet.ts) provisions the room and establishes the host session. Check the configured origins and host permissions if the lobby fails to open.
2. Meet handles the call and the interviewer’s private suggestions. Check with separate host and candidate profiles. A working video stream alone does not verify transcription or follow-ups.
3. The report worker delivers the result to the [dashboard callback](../src/app/api/interviewer/report-ready/route.ts). If the room closed but the dashboard has no report, check worker completion and callback delivery separately.

The separately deployed Meet backend handles room and worker operations. The [Interviewer backend](../Interviewer/backend) is a different service.

## Trace candidate practice

The [practice UI and services](../src/training) use [training routes](../src/app/api/training) and a [Prisma client](../src/training/lib/db.ts). The [schema](../prisma/schema.prisma) describes the data model. The [database migrations](../supabase/migrations) and [practice seed script](../scripts/seed-practice.mjs) prepare a new environment.

Coding exercises pair question IDs with runnable fixtures. Use the [coding checks](../scripts/coding) and [practice guide](practice-workspace.md) to verify both the catalog and execution against Judge0. Passing the catalog check alone does not run candidate code.

## Data boundaries

- Keep provider credentials, relay signing secrets, service-role keys and Judge0 tokens on the server. See [personal AI configuration](personal-ai.md) for user-provided credentials.
- Use synthetic résumés, voices and answers in [tests](../tests). Keep candidate links, transcripts and session cookies out of logs and issue threads.
- Verify access as both participant roles when changing the host handoff, private follow-ups or report delivery. Treat scores as evidence for a reviewer to check.
