# Interview operations

[Overview](../README.md) · [Architecture](architecture.md) · [Local setup](local-development.md)

## Diagnose a failed interview

| Symptom | Check first | Next step |
| --- | --- | --- |
| A manual quick launch timed out | Check whether the original request created an interview. | Retry with the same UUID in `Idempotency-Key`. Use a new UUID only for a new launch. |
| The browser connects but no voice plays | Check microphone permission, relay health and the browser’s WebSocket connection. | Separate missing transcription from missing generated text or audio playback. |
| The AI interview ended without a score | Check that the saved session contains candidate answers, including the final turn. | For a session with answers, check report generation and recovery below. |
| The host cannot enter a room | Check the Meet origins, host access and bridge configuration. | Test the handoff as the host separately from joining with the candidate invite. |
| A completed human interview has no report | Check the Meet worker and dashboard callback status. | Confirm the worker delivered the result to the matching interview before retrying delivery. |

## AI report recovery

For an eligible session, the owner can use **Generate Report** from the results view. The [summary route](../src/app/api/ai/summarize/route.ts) and [scheduled retry route](../src/app/api/voice/retry-reports/route.ts) are separate from the Meet worker.

Apply the database migrations before enabling scheduled retries. Configure a trusted scheduler to send a GET request to `/api/voice/retry-reports` with the header `Authorization: Bearer <CRON_SECRET>`. A one-minute interval is an option where the hosting plan permits it. Store the secret in the scheduler's secret settings. Keep it out of URLs and logs.

After recovery, reopen the report from the dashboard and compare its evidence with the saved answers. Retrying a report cannot recover audio that was never captured.

## Hosted service configuration

**Data access.** Check row-level security and access policies for tables exposed through Supabase. Verify private results with a second test account before sharing an environment. If you run the separate [FastAPI backend](../Interviewer/backend/app/main.py), restrict its allowed origins to the intended frontend and keep its storage credentials separate from the web app.

**Voice.** Serve the application over HTTPS and configure a reachable WSS relay URL. Include the exact app origin in `GROQ_VOICE_ALLOWED_ORIGINS`. Configure the same `VOICE_RELAY_SECRET` on the web server and relay. For database-backed checks, set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` on the server. Keep the service-role key out of the browser. Test a first connection after an idle period to detect cold starts.

**Meet.** Choose the [bridge configuration](../src/lib/human-meet.ts) that matches the hosting arrangement.

- For a same-origin deployment, route `/meet` to the Meet frontend and set `MEET_FRONTEND_ORIGIN` to the dashboard's HTTPS origin followed by `/meet`.
- For separate subdomains, set `MEET_FRONTEND_ORIGIN` to the public Meet HTTPS origin. Use a dedicated parent domain you control and configure the same `MEET_SHARED_COOKIE_DOMAIN` on both backends. Never share cookies across unrelated tenants.
- Set `MEET_INTERNAL_API_URL` to the Meet HTTPS API base and `MEET_BRIDGE_ORIGIN` to the dashboard origin. Match `MEET_HOST_BRIDGE_SECRET` on the two servers. Configure `VITE_INTERVIEW_PLATFORM_ORIGIN` for the Meet frontend and `INTERVIEW_DASHBOARD_CALLBACK_URL` for its report worker.

## Local restore drill

Use a completed synthetic human interview. Pass the dashboard interview UUID (the Meet creation key) from the saved report URL.

```sh
python scripts/verify-interview-restore.py INTERVIEW_UUID
```

The drill dumps the two running PostgreSQL databases. It restores each into a newly created scratch database with the same installed roles and extensions. It compares the selected report, transcript and ownership identifiers with the source. It also archives the local Supabase Storage mount, extracts it into a temporary directory and compares every file. Scratch databases and temporary files are removed on exit. Run during a quiet storage period so a concurrent upload cannot invalidate the file comparison.

For disaster recovery, keep encrypted off-host database backups, storage object versions, database roles, extensions and the deployment secrets required to start a replacement installation. Exercise a restore from those retained backups in staging. A local drill uses the installed database cluster and current files.

## Alert checks

Have an independent monitor run the following command from the Meet backend. Alert on a nonzero exit status or a missing heartbeat. The JSON output contains aggregate counts only.

```sh
python manage.py check_interview_health
```

The check covers recent capture failures, slow finalization, overdue report work, blocked scoring and repeated dashboard delivery failures. Check the report worker and provider cooldown before retrying a job. Keep transcript text and media out of notifications.

For a hosted environment, configure a recipient in the monitoring service and send a test incident. Configure a spending threshold in each billable provider account and verify the recipient there too. Application usage limits apply to requests passing through this application.
