# Antifirm coding practice demo

Local preview only. From this folder run `./start.ps1` in PowerShell with Docker Desktop and Node installed. It opens http://127.0.0.1:4178/. The demo uses the adjacent project's installed Monaco and Lucide packages during setup. Docker images and database storage are managed by Docker Desktop. The engine is [Judge0 CE 1.13.1](https://github.com/judge0/judge0/releases/tag/v1.13.1).

Run checks the visible examples. Submit checks all cases. Click the timer to restart an attempt or the reset icon to restore only the code. The timer measures wall time from first opening the problem, including time away, until the first successful submission was sent. The browser saves drafts and the last 15 submissions per problem locally. Judge0 also keeps submissions in its own local database.

Run `node verify.mjs` and then `node browser.cjs` with the demo running for engine and browser checks. These use local synthetic examples. No connection to Antifirm accounts or production data.

For local trusted testing only. The Judge0 worker uses privileged Docker mode on a dedicated internal network. Do not publish these ports or accept untrusted users. Stop the demo services with `docker compose down` and stop the demo's Node server separately. This retains the database.
