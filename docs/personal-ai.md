# Personal AI connections

Users with verified accounts can select one active connection under Account Settings → AI models. Changing it affects future requests. A short chat completion verifies access before replacement. This check does not prove support for streaming, structured output, speech, or transcription. Disconnect deletes the database row. It does not revoke provider credentials or erase database backups.

## Server setup

1. Apply the 20261213000002 through 20261213000004 Supabase migrations before enabling the feature. Verify that anon and authenticated have no privileges on personal_ai_connections. The service role must stay server-side.
2. Generate a dedicated 32-byte random secret and store its standard base64 encoding as AI_CONNECTION_KEY in the deployment secret manager. Use different keys per environment. Keep it out of client bundles, build logs and source control. Keep a protected backup. Replacing it without re-encrypting the records requires users to reconnect. With the setting absent, personal connections are disabled and the app uses the managed configuration.
3. Set NEXTAUTH_URL to the canonical HTTPS site origin. Disable body and Authorization header capture in reverse proxies, application monitoring and request tracing. Exclude the key form from any session replay service.
4. Optionally set AI_LITELLM_ORIGINS to a comma-separated list of reviewed HTTPS origins, e.g. https://ai.example.com. Use dedicated domains with public IPv4 DNS records and valid TLS certificates on port 443. The app appends /v1/chat/completions. Use restricted, budgeted virtual keys. Do not allow shared user-controlled domains, open proxies or dynamic upstream URLs. Restrict outbound network access separately. For a self-hosted Ollama model, publish its alias through an approved LiteLLM gateway.
5. After rollout, test sign-in, connection save, streaming generation, cross-account isolation and disconnect with disposable accounts. Check provider logs for usage, without retaining prompts or secrets.

## Scope

Personal models serve authenticated practice generation, follow-ups and grading, interview planning/refinement, résumé parsing and fit, job analysis, interviewer suggestion/evaluation API calls and owner-requested summaries. Groq speech is opt-in for practice TTS and the signed-in transcription API. Live use is a separate opt-in. The hosted Groq relay and Meet workers use signed calls to the app for generation and optionally Groq speech. The app resolves the owner from the stored run, validates a short-lived signature and checks a unique nonce. Background reports use the same owner binding. Report keys and voice tickets are never provider keys.

The first live launch pins the encrypted connection fingerprint. Changing or deleting the key interrupts linked runs and pending reports. Review pending jobs before replacing keys. Older rooms retain managed routing. LiveKit charges, microphone checks and non-Groq relay implementations stay managed.

Build the Meet overlay with python scripts/build-meet-personal.py <path-to-meet-src>. Verify the four original file hashes in baseline.sha256 before installing the generated backend and agents files and restarting the three Meet processes. The Python client targets https://intcopilot.vercel.app. Update it and the relay origin together when changing domains.

Personal calls use a separate per-account request budget instead of the daily generation allowance. Connection tests default to five per minute. Existing session and infrastructure policies still apply. Requests routed to a personal provider fail on provider errors without using the managed model as a retry.

Only approve providers permitted to process the relevant candidate information. Server-side encryption protects database contents, but a compromised application server with database and key access can decrypt connections. If compromise is suspected, revoke affected credentials at the provider and replace the encryption key after handling existing connections.
