# Observed interview results

## Local AI relay probe

Two synthetic local relay sessions reached completion and saved via the candidate API. The timed session replayed a spoken synthetic fixture in paced PCM chunks and measured five replies on the relay client clock. [Raw timing data](local-ai-relay-probe.csv)

| Endpoint | Replies | Median | Range |
| --- | ---: | ---: | ---: |
| Final transcript to first next-question text event | 5 | 2.55 s | 0.63–3.27 s |
| Final transcript to first relay audio frame | 5 | 2.55 s | 0.63–3.27 s |
| End marker for injected clip to first relay audio frame | 5 | 3.57 s | 1.67–4.26 s |

The injected clip marker is a harness timestamp after sending paced chunks, and the audio endpoint is frame receipt in the test client. These are relay diagnostics. They do not include browser buffering or playback and do not establish end-of-speech-to-audible-reply latency. The API accepted the save requests. This test did not reopen a scored browser report.

## Historical report coverage

Three available human interview reports from synthetic local tests assessed 10 of 14 job requirements in total. Two reports were from the five-session smoke series and one was from a separate local run. Reports missing from the smoke logs are excluded here and remain counted in the separate report reliability result. Coverage measures how many requirements received an assessment. [Report coverage counts](historical-report-coverage.csv)

## Hosted access check

Guest room creation for the hosted interviewer-led test returned HTTP 403 with a private-workspace response. The hosted AI browser smoke script could not find the guest entry control. No hosted interview performance sample was collected by these guest attempts.

Local setup used the existing Docker and Supabase services. Two additive SQL files from the repository were applied to the local database so the checkout could look up project roles and reserve fresh rooms: `20261210000000_workspace_performance.sql` and `20261206000002_manual_human_launch.sql`. No hosted access settings or hosted database schemas were changed.

## Local interviewer-led browser probe

The linked room accepted two synthetic browser participants. It transcribed a spoken Flask API answer and showed answer-specific questions in the interviewer's panel. The first recorded UI observation used a visibility check after the clip ended. The suggestion request had already returned by that point, so this observation cannot establish when the question first appeared. The scripted click on a follow-up timed out before the report stage. No follow-up latency percentile or reopened report is counted from this probe.
