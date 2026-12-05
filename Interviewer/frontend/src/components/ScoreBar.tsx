/**
 * ScoreBar — Horizontal progress bar for displaying dimension scores.
 * Used in RoleDetail and CandidateDetail for fit score breakdowns.
 */

interface ScoreBarProps {
  label: string
  value: number
  max?: number
  color?: string
}

export default function ScoreBar({ label, value, max = 100, color }: ScoreBarProps) {
  const barColor = color
    || (value >= 75 ? 'var(--success)' : value >= 55 ? 'var(--warning)' : 'var(--danger)')

  return (
    <div className="score-bar-row">
      <div className="score-bar-label">{label}</div>
      <div className="score-bar-track">
        <div
          className="score-bar-fill"
          style={{
            width: `${(value / max) * 100}%`,
            background: color ? undefined : `linear-gradient(90deg, var(--accent), var(--accent-light))`,
            backgroundColor: color || undefined,
          }}
        />
      </div>
      <div className="score-bar-value">{value.toFixed(0)}</div>
    </div>
  )
}
