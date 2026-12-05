/**
 * InterviewHeader — Top bar for the interview room.
 * Displays interview title, timer, recording status, and STT status.
 */

interface InterviewHeaderProps {
  title: string
  elapsed: number
  isRecording: boolean
  sttActive: boolean
}

function formatTimer(s: number): string {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
}

export default function InterviewHeader({ title, elapsed, isRecording, sttActive }: InterviewHeaderProps) {
  return (
    <div className="ir-topbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--accent)' }} />
        <div className="ir-topbar-title">{title}</div>
      </div>
      <div className="ir-topbar-status">
        <span className="ir-timer">{formatTimer(elapsed)}</span>
        {isRecording && (
          <span className="ir-status-pill">
            <span className="ir-status-dot recording" /> REC
          </span>
        )}
        <span className="ir-status-pill">
          <span className={`ir-status-dot ${sttActive ? '' : 'inactive'}`} />
          {sttActive ? 'listening' : 'STT off'}
        </span>
      </div>
    </div>
  )
}
