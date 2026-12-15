type ScoreEntry = { score?: number | string | null } | null | undefined;

// Capture gaps at generation time so later edits to the rubric cannot change a saved report.
export function unscoredCriteria(criteria: unknown, evaluations: unknown): string[] {
  if (!Array.isArray(criteria)) return [];
  const missing = new Map<string, string>();
  const labels = new Map<string, string>();
  const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.]$/, "");
  for (const item of criteria) {
    const name = typeof item?.name === "string" ? item.name.trim() : "";
    if (!name) continue;
    const key = normalize(name);
    missing.set(key, name);
    // The model sometimes repeats the entire "name: description" prompt label.
    if (typeof item.description === "string") {
      labels.set(normalize(name + ": " + item.description.trim()), key);
    }
  }
  if (Array.isArray(evaluations)) {
    for (const item of evaluations) {
      if (typeof item?.name !== "string") continue;
      if (typeof item.score !== "number" && typeof item.score !== "string") continue;
      const score = Number(item.score);
      if (score >= 1 && score <= 10) {
        const key = normalize(item.name);
        missing.delete(missing.has(key) ? key : labels.get(key) ?? key);
      }
    }
  }
  return [...missing.values()];
}

export type SessionScoreInsights =
  | {
      questionEvaluations?: ScoreEntry[] | null;
      criteriaEvaluations?: ScoreEntry[] | null;
    }
  | null
  | undefined;

function averageScore(entries: ScoreEntry[] | null | undefined): number | null {
  if (!Array.isArray(entries) || entries.length === 0) return null;
  const scores = entries
    .map((entry) => {
      if (!entry || entry.score == null) return null;
      return typeof entry.score === "number"
        ? entry.score
        : Number(entry.score);
    })
    .filter((score): score is number => Number.isFinite(score));
  if (scores.length === 0) return null;
  return scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

export function getSessionOverallScore(
  insights: SessionScoreInsights,
): number | null {
  const questionScore = averageScore(insights?.questionEvaluations);
  if (questionScore !== null) return questionScore;
  return averageScore(insights?.criteriaEvaluations);
}

export function usesQuestionEvaluationScore(
  insights: SessionScoreInsights,
): boolean {
  return averageScore(insights?.questionEvaluations) !== null;
}
