/**
 * TranscriptOverlay — Floating transcript bubbles displayed over the video area.
 * Shows the last N transcript entries with speaker labels and timestamps.
 */
import React from 'react'
import type { TranscriptEntry } from '../types'

interface TranscriptOverlayProps {
  entries: TranscriptEntry[]
  interimText: string
  currentSpeaker: 'interviewer' | 'candidate'
  candidateName: string
  /** How many recent entries to show */
  maxVisible?: number
}

const TranscriptOverlay = React.forwardRef<HTMLDivElement, TranscriptOverlayProps>(
  ({ entries, interimText, currentSpeaker, candidateName, maxVisible = 4 }, ref) => {
    return (
      <div className="ir-transcript-overlay">
        {entries.slice(-maxVisible).map((entry, idx) => (
          <div key={idx} className="ir-transcript-bubble">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {entry.questionNum && (
                <span className="q-label">Question {entry.questionNum}</span>
              )}
              {!entry.questionNum && entry.speaker === 'candidate' && (
                <span style={{ fontSize: 12, fontWeight: 600, color: '#5583f7' }}>
                  {candidateName}
                </span>
              )}
              <span className="q-time">{entry.time}</span>
            </div>
            <div className="q-text">{entry.text}</div>
          </div>
        ))}
        {interimText && (
          <div className="ir-transcript-bubble" style={{ opacity: 0.6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: currentSpeaker === 'interviewer' ? 'var(--accent)' : '#38bdf8' }}>
                {currentSpeaker === 'interviewer' ? 'Interviewer' : candidateName}
              </span>
            </div>
            <div className="q-text" style={{ fontStyle: 'italic' }}>{interimText}...</div>
          </div>
        )}
        <div ref={ref} />
      </div>
    )
  }
)

TranscriptOverlay.displayName = 'TranscriptOverlay'
export default TranscriptOverlay
