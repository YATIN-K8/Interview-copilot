/**
 * ScoreRing — Circular progress ring for displaying scores (0–100).
 * Used in CandidateDetail for interview segment scores.
 */

interface ScoreRingProps {
  score: number
  label: string
  size?: number
}

export default function ScoreRing({ score, label, size = 72 }: ScoreRingProps) {
  const r = (size / 2) - 8
  const circ = 2 * Math.PI * r
  const fill = circ - (score / 100) * circ
  const color = score >= 75 ? 'var(--success)' : score >= 55 ? 'var(--warning)' : 'var(--danger)'

  return (
    <div style={{ textAlign: 'center' }}>
      <div className="score-ring">
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle className="ring-bg" cx={size / 2} cy={size / 2} r={r} />
          <circle
            className="ring-fill"
            cx={size / 2} cy={size / 2} r={r}
            stroke={color}
            strokeDasharray={circ}
            strokeDashoffset={fill}
          />
        </svg>
        <div className="ring-text" style={{ color }}>
          <span>{score.toFixed(0)}</span>
        </div>
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6, maxWidth: 80 }}>{label}</div>
    </div>
  )
}
