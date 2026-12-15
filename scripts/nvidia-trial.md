# Antifirm NVIDIA synthetic trial

Run from repository root with Python 3.13 and ffmpeg on PATH. PowerShell setup and offline checks

    python -m venv build/nvidia-qa
    build/nvidia-qa/Scripts/python.exe -m pip install nvidia-riva-client==2.29.0
    build/nvidia-qa/Scripts/python.exe scripts/test_nvidia_trial.py

For one hosted test, enter the key in the hidden terminal prompt

    build/nvidia-qa/Scripts/python.exe scripts/nvidia_trial.py --synthetic --prompt-key

Alternatively omit --prompt-key if NVIDIA_API_KEY is already set. Never commit a key.
This sends a fixed fictional answer to Magpie, streams synthesized speech to Nemotron ASR,
requests two different follow-ups from Lightning, voices only the interviewer question,
and scores the original answer with Ultra. Each complete run uses five HTTP calls and
one gRPC stream. Check your account limits before repeating.

Inspect build/nvidia-trial/<run>/ for both WAV files and report.json.
Compare reference and transcript, listen for pronunciation, and review the evidence.
Timing includes full response downloads. ASR timing includes audio playback duration
and conversion. These are component timings, not browser latency or live interview results.
Tests use fake network responses. A quote match checks text only, not scoring quality.

Keep this separate from candidate data and production routes.
[NVIDIA trial terms](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf)

## Five-model text benchmark

Use the same environment for a routed test with fictional data

    build/nvidia-qa/Scripts/python.exe -c "import getpass,subprocess,sys;sys.exit(subprocess.run(['node','--import','tsx','scripts/nvidia-bench.ts','--synthetic','--route'],input=getpass.getpass('API key: ').encode()).returncode)"

Remove '--route' to run the identical evidence exercise separately on each model.
The Python speech test uses only NVIDIA. Routing tests can also use Groq and Gemini. Cooldowns are in memory and cannot coordinate
multiple server instances. A shared account quota may exhaust every NVIDIA model.
A successful reply does not establish factual accuracy. Check for unsupported comparisons.


## Cross-provider checks

Use a free-tier test credential per provider. The router cannot detect billing plans.
To include Groq and Gemini, set GROQ_API_KEY and GEMINI_API_KEY in the ignored
.env.local file. OPENAI_API_KEY is also accepted for Groq only when OPENAI_BASE_URL
exactly matches https://api.groq.com/openai/v1. Keys are never reused between hosts.

    build/nvidia-qa/Scripts/python.exe -c "import getpass,subprocess,sys;sys.exit(subprocess.run(['node','--env-file=.env.local','--import','tsx','scripts/nvidia-bench.ts','--synthetic','--handoff'],input=getpass.getpass('API key: ').encode()).returncode)"

- --handoff simulates upstream HTTP 429 before real calls to each configured destination.
  Check for skipped credentials. This does not intentionally consume an entire quota.
- --route exercises ordinary routing, first eligible NVIDIA models, then optional Gemini,
  finally Groq with a reserved share of the deadline.
- --diagnose probes the three slow endpoints with 95 second timeouts. --glm
  checks streaming until first event only. Neither is a latency benchmark for the app.
- An HTTP 429 with independent backups cools the entire affected provider for
  Retry-After or 60 seconds. A transport timeout or 5xx cools the affected model.
  Authentication, permission and request validation failures stop the chain.
- Only non-streaming text on fictional fixtures is routed. There is no automatic
  change to production, personal keys, speech, or live interview traffic.

## Local Antifirm session

Run npm run interview:local from a terminal with the Python environment above installed,
ffmpeg on PATH, and the Groq credentials in .env.local. The credential prompt is hidden.
The session starts a short-lived relay with its own signing secret, sends fixed synthetic
audio and text, exercises the app's rubric, résumé matching, copilot, practice prompt
and scoring services, and writes an offline report to build/local-interview/index.html.
The speaker tracks are separate. Only the project answer uses microphone-format audio.
The loopback adapter uses Magpie and Nemotron ASR first and retries on Groq on failure.
This does not open a video room, write to Supabase or change real interview routing.

To view the latest synthetic result in the signed-in development dashboard, set
ANTIFIRM_SYNTHETIC_PREVIEW=1 for next dev on loopback and visit /local-interview.
The latest synthetic result is shared by users on that development instance.
Keep the development server local.

## Local dashboard integration

Use local Supabase and a dedicated fictional QA account. Keep all participants synthetic.
The dashboard requires development mode and ANTIFIRM_SYNTHETIC_PREVIEW=1.
Use the id from the local authenticated /api/auth/session response with
npm run interview:local -- --dashboard <synthetic-account-uuid>.
The process prompts for a transient NVIDIA credential and serves that account for 24 hours.
Its loopback port and random session token live in the current user's home directory.
Set ANTIFIRM_AI_ORIGIN=http://127.0.0.1:3000 in the local Groq relay process.
The Meet development containers use host.docker.internal:3000 when
src/backend/.antifirm-local-synthetic and src/agents/.antifirm-local-synthetic exist in
the sibling MEET_ALTERNATIVE checkout. Restart those development services after changes.
Remove the markers after testing and stop the gateway. Keep these files out of images.
The normal production build disables this local trial. No cloud credential is bundled.
