# Candidate practice

## Local coding practice

Practice → Coding opens `/training/coding`. Every coding question has a Solve in editor link. Python and JavaScript solutions run on local Judge0 CE. SQL tasks run SQLite queries in a fresh read-only fixture database inside Judge0. Framework exercises default to native Java, TypeScript or Angular. The prior Python and JavaScript behavior exercises remain available separately. Text practice remains available for design, library-specific and complexity discussions. No model or inference key is involved.

1. In `practice demo/native`, use `npm ci --force --ignore-scripts` (the Node binary targets the Linux worker even on Windows) and `node setup.mjs`. Then in `practice demo`, run `node setup.cjs` and `docker compose up -d --build`. The separate demo website on port 4178 is optional.
2. Set the server-only `JUDGE0_LOCAL_TOKEN` in the root ignored `.env.development.local` to the local Judge0 configuration's `AUTHN_TOKEN`. Never expose this setting to browser code. Without this setting the Coding tab stays hidden.
3. Start Antifirm on loopback using the same hostname as NEXTAUTH_URL. Open http://localhost:3000/training/coding after signing in.

### Required steps for every new coding question

1. Use Node 24 from the repository root. Append the SHA-256 hex digest of the language followed by the exact question text to `scripts/coding/sources.json`. Preserve previous positions and existing function names to keep links and drafts stable.
2. Add an exercise in the relevant module in `scripts/coding`. Specify a precise contract, deterministic ordering or validator, two examples and at least three distinct hidden cases including boundaries and counterexamples. Add an independent function of the same name in `oracles.py` for each JavaScript solution. For SQL, supply schema, ordered read-only queries and fixtures including empty and unmatched rows.
3. For any language or framework prompt, register a native exercise under `src/training/lib/coding/native*.mjs` and extend detection in `scripts/coding/catalog.mjs` for new frameworks. Include the exact callable API, imports and starter, at least five distinct checks, a passing reference in `scripts/coding/native-solutions.mjs` and a failing starter. Test-writing exercises must run against both working and faulty implementations. Run `node --env-file=.env.development.local scripts/coding/native-test.mjs` to check only the native runners. No candidate code should run on the host. Keep new dependencies pinned inside the worker and keep networking off.
4. Run `node scripts/coding/catalog.mjs --write`. Review changes to the answer keys in `src/training/lib/coding/bank.json` against the original prompt. Never run candidate code in the catalog generator.
5. Start local Judge0 and run `npm run coding:verify`. Only successful full verification updates `scripts/coding/verified.json`. Unchanged runs reuse local receipts keyed by the solution, exercise and judge implementation. For a fresh run use a clean build/coding-checks folder.
6. Run `npm run test:web` and seed the local practice bank. Both reject incomplete mappings, stale fixtures or missing verification. Check the new link in Questions, run an incorrect and a correct submission, and reload to check persistence.

### Native execution

Judge0 runs a fixed Python launcher in its isolated worker because additional file uploads are disabled. The launcher writes the submitted source as data, then runs javac and Java or tsc and Node inside the same isolated job. Angular uses TestBed with a simulated DOM. The starter and harness share one compilation unit. Keep the supplied names and imports. A submission compiles once for its whole set of checks, so timing and memory apply to the batch. Hidden checks are withheld from the UI but are not confidential against code inspecting its own files. Use this local setup for practice only. Passing examples do not prove design pattern choice or absence of races.

### Attempts

Run executes examples. Submit includes private cases. The elapsed clock includes time away from the page and freezes at the first accepted submission's send time. Selecting the clock starts a new attempt. Drafts and the latest 15 submissions per challenge are kept per user in this browser. Clearing browser storage removes this history. Judge0 also retains code in its local database. Do not submit secrets. Coding results are independent of interview scores and practice analytics.

This setup is for trusted local development. Judge0's worker runs in privileged Docker mode. Keep it isolated from public access. The app accepts only matching loopback origins and applies a separate rate budget for code runs.

Open Practice in the workspace sidebar or visit /training/dashboard. Practice sessions, scores and reviews are personal to the signed-in account. Practice scores use a 0–100 scale and never feed hiring reports. A score below 70 queues the question for review after completion. Candidates can also save a question directly in Questions before answering it.

## Setup

1. Use the same PostgreSQL project as Antifirm. Apply the two 20261213 practice migrations through the normal Supabase migration process. They create a private antifirm_practice schema. Its foreign keys reference auth.users. Keep it outside the exposed PostgREST schemas.
2. Set PRACTICE_DATABASE_URL on the server, or use DATABASE_URL if it already targets the same database. Use a connection string appropriate for Prisma and the deployment's connection pool. The server role needs schema usage and table read/write access. Do not expose the connection string to the browser.
3. Run npm ci to generate Prisma Client. With the same server connection variable loaded, run node scripts/seed-practice.mjs. The seed command skips existing questions, so it can be run repeatedly. Keep the MIT notice in public/licenses/practice.txt in copies.
4. Use Antifirm's existing NextAuth, generation and usage settings. Practice feedback uses the report model. Speech input uses the existing transcription endpoint. English playback uses the configured Groq speech service. Spanish practice supports text and microphone input.
5. Run npm run test:web and npm run build. Verify a new session from Questions, save and submit an answer, then reopen the result from History. Verify that a second account cannot see or delete the session.

## Operational notes

The database migration and seed command are separate from deployment. No schema changes or imports happen on first page load. The question library contains technical, coding, behavioral and system design exercises. It does not identify the questions as authentic company interview questions. Review third-party content provenance before commercial distribution.

AI feedback is generated after each answer. In simulation mode, feedback is withheld until completion. The stored grade is the rounded mean of answered questions. Invalid model responses do not create zero grades. Mic input and spoken playback use independent quotas. Practice sessions count toward the existing start allowance.
