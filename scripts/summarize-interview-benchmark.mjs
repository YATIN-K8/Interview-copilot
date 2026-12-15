import { readFile } from 'node:fs/promises';

// Input is JSON Lines. Use anonymous IDs and a shared monotonic clock for
// each pair of timestamps. Never write transcripts or auth data to this file.
const [file, ...options] = process.argv.slice(2);
if (!file || options.some(option => option !== '--strict')) {
  throw new Error('Usage: node scripts/summarize-interview-benchmark.mjs <measurements.jsonl> [--strict]');
}

const events = (await readFile(file, 'utf8')).split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
const sessions = new Map();
const turns = new Map();
const reviews = new Map();
let run = null;

function positive(value) {
  return Number.isFinite(value) && value > 0;
}

function record(map, key, row) {
  if (map.has(key)) throw new Error(`Duplicate benchmark record: ${key}`);
  map.set(key, row);
}

for (const event of events) {
  if (event.kind === 'run') {
    if (run || !event.runId || !event.revision || !event.environment ||
        !['browser-output', 'physical-speaker'].includes(event.audioCapture) ||
        !positive(event.responseDeadlineMs?.human) || !positive(event.responseDeadlineMs?.ai) ||
        !positive(event.reportDeadlineMs)) throw new Error('Invalid or duplicate run metadata');
    run = event;
    continue;
  }
  if (!event.sessionId) throw new Error('Every record needs an anonymous sessionId');
  if (event.kind === 'session') {
    if (!['ai', 'human'].includes(event.mode) || !['synthetic', 'volunteer'].includes(event.participants) ||
        typeof event.reportReopened !== 'boolean' || !event.role) throw new Error('Invalid session record');
    record(sessions, event.sessionId, event);
  } else if (event.kind === 'turn') {
    if (!event.turnId || !Number.isFinite(event.speechEndMs) ||
        (event.responseMs !== null && (!Number.isFinite(event.responseMs) || event.responseMs < event.speechEndMs))) {
      throw new Error('Invalid turn timing. Use responseMs: null when a response never arrived.');
    }
    record(turns, `${event.sessionId}/${event.turnId}`, event);
  } else if (event.kind === 'review') {
    if (!event.reviewerId || !['report', 'transcript'].includes(event.condition) ||
        !positive(event.elapsedMs) || typeof event.complete !== 'boolean') throw new Error('Invalid review record');
    record(reviews, `${event.sessionId}/${event.reviewerId}`, event);
  } else {
    throw new Error(`Unknown benchmark event kind: ${event.kind}`);
  }
}

for (const row of [...turns.values(), ...reviews.values()]) {
  if (!sessions.has(row.sessionId)) throw new Error(`Missing session ${row.sessionId}`);
}
if (options.includes('--strict')) {
  if (!run || !sessions.size) throw new Error('Strict input needs run metadata and at least one session attempt');
  for (const session of sessions.values()) {
    if (!['failed-start', 'abandoned', 'finished'].includes(session.outcome) ||
        !Number.isInteger(session.eligibleTurns) || session.eligibleTurns < 0) throw new Error('Strict session needs outcome and eligibleTurns');
    if ([...turns.values()].filter(row => row.sessionId === session.sessionId).length !== session.eligibleTurns) {
      throw new Error(`Turn records do not match eligibleTurns for ${session.sessionId}`);
    }
    if (session.reportReopened && (session.outcome !== 'finished' || !positive(session.reportLatencyMs) ||
        session.reportLatencyMs > run.reportDeadlineMs)) throw new Error('Reopened report needs a valid latency within the deadline');
  }
}

function summarize(samples) {
  const sorted = samples.toSorted((a, b) => a - b);
  const rank = p => sorted[Math.ceil(p * sorted.length) - 1] ?? null;
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  return { n: sorted.length, p50Ms: sorted.length ? median : null, p95Ms: rank(0.95) };
}

const cohorts = [];
for (const mode of ['ai', 'human']) {
  for (const participants of ['synthetic', 'volunteer']) {
    const group = [...sessions.values()].filter(row => row.mode === mode && row.participants === participants);
    if (!group.length) continue;
    const ids = new Set(group.map(row => row.sessionId));
    const observations = [...turns.values()].filter(row => ids.has(row.sessionId));
    const timed = observations.filter(row => row.responseMs !== null);
    const durations = timed.map(row => row.responseMs - row.speechEndMs);
    const deadline = run?.responseDeadlineMs[mode];
    const finished = group.filter(row => row.outcome === 'finished');
    const reports = group.filter(row => row.reportReopened);
    cohorts.push({
      mode, participants, sessions: group.length, roles: [...new Set(group.map(row => row.role))],
      finishedSessions: group.every(row => row.outcome) ? finished.length : null,
      failedStarts: group.every(row => row.outcome) ? group.filter(row => row.outcome === 'failed-start').length : null,
      reportsReopened: reports.length,
      reportTurnaround: summarize(reports.map(row => row.reportLatencyMs).filter(positive)),
      latencyEndpoint: mode === 'ai' ? 'AI playback onset' : 'copilot suggestion visible',
      eligibleTurnsLogged: observations.length,
      timedSessions: new Set(timed.map(row => row.sessionId)).size,
      turnsWithoutResponse: observations.length ? observations.length - timed.length : null,
      responseDeadlineMs: deadline ?? null,
      turnsWithinDeadline: deadline ? durations.filter(ms => ms <= deadline).length : null,
      p95TailObservations: durations.length ? durations.length - Math.ceil(0.95 * durations.length) : null,
      ...summarize(durations),
    });
  }
}

const reviewResults = Object.fromEntries(['transcript', 'report'].map(condition => {
  const group = [...reviews.values()].filter(row => row.condition === condition);
  const completed = group.filter(row => row.complete);
  return [condition, { reviewers: new Set(group.map(row => row.reviewerId)).size, attempts: group.length,
    incomplete: group.length - completed.length, ...summarize(completed.map(row => row.elapsedMs)) }];
}));
const pairedSavings = [];
for (const reviewerId of new Set([...reviews.values()].map(row => row.reviewerId))) {
  const completed = [...reviews.values()].filter(row => row.reviewerId === reviewerId && row.complete);
  const transcript = summarize(completed.filter(row => row.condition === 'transcript').map(row => row.elapsedMs)).p50Ms;
  const report = summarize(completed.filter(row => row.condition === 'report').map(row => row.elapsedMs)).p50Ms;
  if (transcript !== null && report !== null) pairedSavings.push(transcript - report);
}
console.log(JSON.stringify({ run, cohorts, reviews: reviewResults,
  pairedReviewSavings: { reviewers: pairedSavings.length, medianMs: summarize(pairedSavings).p50Ms } }, null, 2));
