# Run Antifirm locally

[Overview](../README.md) · [Architecture](architecture.md) · [Operations](interview-operations.md)

Start with the dashboard. Add the voice relay, practice data, code runner or video service only for the workflow you need. These instructions assume a fresh local database and commands run from the repository root.

## 1. Install the web app and start Supabase

Use Node.js 24 (the version used in CI), npm and a running Docker engine. The first install downloads model dependencies and generates Prisma Client. The first Supabase start pulls container images and applies the [migrations](../supabase/migrations).

```sh
npm ci
npx supabase start
npx supabase status
```

Keep the status output private. It contains local credentials. The project uses custom ports in [config.toml](../supabase/config.toml) and retains the original `aural` project ID for compatibility with existing volumes. Check for an existing stack before reusing it. Never apply the initial schema by hand to a populated database.

## 2. Configure a local environment

Copy [.env.example](../.env.example) to `.env.local` if that file does not already exist. In PowerShell use `Copy-Item .env.example .env.local`. In a POSIX shell use `cp -n .env.example .env.local`.

| Variable | Local value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_URL` | API URL from Supabase, normally `http://127.0.0.1:64321` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_ANON_KEY` | The local anonymous key |
| `SUPABASE_SERVICE_ROLE_KEY` | Local service role key, server only |
| `DATABASE_URL` | PostgreSQL connection string from Supabase, normally on port `64332` |
| `NEXTAUTH_URL`, `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` for both |
| `NEXTAUTH_SECRET` | A new random value for this environment |
| `VOICE_RELAY_SECRET` | A separate random value, shared by this web app and its relay |

Run this once **per secret** and store each value privately. Never put a secret in a variable beginning with `NEXT_PUBLIC_`.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
```

Run `npm run dev`. Open [localhost:3000](http://localhost:3000), choose **Continue as Guest**, enter a test name and check that the dashboard opens. Use the same host for the browser and authentication. Restart the web app after changing environment variables.

## 3. Choose a workflow

### AI voice interview

The following is one Groq configuration for local development. Edit the matching entries in `.env.local` and supply a valid key privately. Model calls use the configured provider's quota even when the app runs locally.

```dotenv
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_API_KEY=<your Groq API key>
INTERVIEW_VOICE_PROVIDER=groq
OPENAI_VOICE_RELAY_PORT=8767
NEXT_PUBLIC_OPENAI_VOICE_RELAY_URL=ws://localhost:8767
NEXT_PUBLIC_VOICE_RELAY_PRIMARY=openai
GROQ_VOICE_ALLOWED_ORIGINS=http://localhost:3000
```

The `openai` browser setting selects the relay connection. The [launcher](../server/start-interview-voice.ts) selects the provider. The [Groq configuration](../server/groq-config.ts) accepts the key above on the Groq endpoint. Set `GROQ_API_KEY` separately if the relay has its own key. For a local quota and concurrency check, set `ENABLE_VOICE_RELAY_ADMISSION=1`.

Restart the web app and run `npm run dev:interview-voice` in a second terminal. Check [relay health](http://localhost:8767/health), then test an actual session.

1. In **Interviews**, create an interview for a fictional role. Paste a job description, optionally upload a synthetic résumé, review the generated questions and launch an automated interview.
2. Open the candidate link, grant microphone access and answer the sound check aloud. Use headphones to keep the interviewer's audio out of the microphone.
3. Give a concrete answer. Check the transcript and whether the next question follows the answer or advances the plan. Finish the session.
4. Reopen the result from the dashboard and reload. Confirm that the last answer survived, the report contains evidence from the right answer, and the PDF downloads. If any check fails, see [report recovery](interview-operations.md).

### Practice

With the local database running, verify that the database URL points at your development database. The seed command writes questions and skips existing IDs.

```sh
node --env-file=.env.local scripts/seed-practice.mjs
```

Open [Practice questions](http://localhost:3000/training/questions). Bookmark a question, reload and check Bookmarks. Start a session and reopen the result in History. For executable exercises follow the [Judge0 setup](practice-workspace.md). Keep candidate code inside the isolated runner.

### Human interview

This workflow requires a compatible Meet deployment, its media service and its report worker. The web app alone cannot provision a video room. The [Meet bridge](../src/lib/human-meet.ts) defaults to the following local addresses.

| Component | Development address |
| --- | --- |
| Dashboard and bridge origin | `http://localhost:3000` |
| Meet frontend | `http://localhost:3001` |
| Meet API | `http://localhost:8071/api/v1.0/` |

Configure the host bridge secret on both services. Use a permitted host account and a separate browser profile for the candidate. Verify that only the interviewer sees follow-ups, then finish and reopen the report as the host. See [operations](interview-operations.md) for the hosted handoff.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| Login returns to the login screen | Compare the browser origin with both app URL settings and the OAuth callback if using Google. |
| Microphone test times out | Check browser permission, the selected device, the relay address, allowed origins and the shared signing secret. A successful health request alone does not test speech recognition. |
| Practice is empty | Confirm that the migrations and seed command targeted the same database as the app. |
| Coding is missing | Verify Judge0 and its server-side token before trying the editor. |
| Report is missing | Check the saved messages and the report status independently. See [operations](interview-operations.md). |

Stop each development process with Ctrl+C. Use `npx supabase stop` when finished with this local stack.
