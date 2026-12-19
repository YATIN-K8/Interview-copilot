# Interview benchmark

The historical input summarizes five distinct rooms in `load-1.log` through `load-5.log` under `human-interview-audio-check` in the original tester's temp directory. Two synthetic browser participants joined each room. The five logs contain 10 suggested questions in total. Two show a dashboard report reopened, while three timed out waiting for a report ID. The poll allowed up to 100 attempts with 2.5-second waits plus request time. The runs reused one role and a scripted conversation. These results describe that smoke test and do not establish current production reliability. The logs lack paired timestamps for speech and UI or playback.

## Repeatable performance run

Run 10–20 mock interviews. Balance AI and interviewer-led sessions across two or more roles, and record the application version, test environment, and whether participants are volunteers or synthetic. Keep failed starts and report timeouts in the session count. Use a consistent report reopening deadline, and record it with the run.

Fix the response and report deadlines before running. Spread sessions across multiple test windows. Record sequential and concurrent runs in separate files. Collect at least 100 eligible answers per mode before treating p95 as a résumé headline. With fewer answers, publish the sample size and treat p95 as descriptive. For each cohort, report the deadline success count alongside percentiles for observed replies. Retain first attempts and label retries separately so retries cannot hide failures.

- **Interviewer-led video**. Mark candidate speech end from the candidate's audio as heard by the interviewer. Use the interviewer's browser clock for both that mark and the first visible suggestion attributable to that answer. Count one observation per candidate answer. Exclude unrelated suggestions and record missing responses separately.
- **AI voice**. On the same browser clock, mark the last voiced frame of the candidate's answer and the first audible frame of the AI reply. In an automated run, capture the injected input and browser audio output separately. Use audio onset, including any buffering, for the end point. Report whether the capture represents rendered browser output or physical speaker playback.
- **Review time**. Recruit 3–5 consenting reviewers. Assign each reviewer two comparable interviews, one with a raw transcript and one with the Antifirm report. Rotate the assignment and order across reviewers so participants do not see the same interview twice. Give everyone the same scoring rubric and require a score and supporting evidence. Start the clock when the material is shown. Stop on submission and record incomplete reviews separately. Report median times, sample sizes, and whether submissions contained the required scores and evidence.

Keep notes on roles, attempts, reviewer completion and missing responses with the measurements. Use anonymous IDs and keep any source audio or raw transcripts out of the repository.

## Input format

Record one JSON object per line. These examples show the structure with illustrative times.

```jsonl
{"kind":"run","runId":"pilot-01","revision":"your-commit","environment":"staging-sequential","audioCapture":"browser-output","responseDeadlineMs":{"human":5000,"ai":5000},"reportDeadlineMs":240000}
{"kind":"session","sessionId":"run-01","mode":"human","participants":"volunteer","role":"Product Manager","outcome":"finished","eligibleTurns":2,"reportReopened":true,"reportLatencyMs":19000}
{"kind":"turn","sessionId":"run-01","turnId":"answer-01","speechEndMs":14000,"responseMs":15900}
{"kind":"turn","sessionId":"run-01","turnId":"answer-02","speechEndMs":41000,"responseMs":null}
{"kind":"review","sessionId":"run-01","reviewerId":"reviewer-01","condition":"report","complete":true,"elapsedMs":420000}
```

```sh
node scripts/summarize-interview-benchmark.mjs benchmarks/interviews/historical-human-smoke.jsonl
node scripts/summarize-interview-benchmark.mjs measurements.jsonl --strict
```

The p50 is the median. The p95 uses nearest rank. Missing responses stay in the deadline denominator and are excluded from latency percentiles. Strict mode requires a row for every eligible answer and checks that reopened reports met the report deadline. Review-time savings use the median of within-reviewer differences. Incomplete reviews remain visible in condition-level counts.

## Audio measurement

For AI tests, capture the synthetic candidate input and browser audio output on one synchronized 16-bit stereo PCM timeline, candidate on the left and AI on the right. Preserve the source recording privately and mark a candidate window and reply search window for each turn. Include a reply window even when the AI produces no audio. Pass annotations in this form to the audio tool.

```json
{"sessionId":"ai-01","turns":[{"turnId":"answer-01","candidateWindowMs":[1000,3500],"replyWindowMs":[3000,8500]}]}
```

```sh
python scripts/measure-interview-audio.py aligned-capture.wav turn-windows.json
```

The tool emits turn rows for the summary script. It uses roughly 10 ms blocks, an adjustable RMS threshold, and 30 ms of sustained signal. Verify boundary labels by listening to a subset, especially quiet speech, clipped responses, and apparent timeouts. Keep single-track or unsynchronized recordings out of this benchmark.
