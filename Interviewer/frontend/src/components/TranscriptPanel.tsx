/**
 * TranscriptPanel — Bottom panel showing the full conversation transcript.
 * Renders as a proper scrollable panel (not a floating overlay).
 * Used in the Interview Workspace bottom section.
 */

import React from 'react'
import type { TranscriptEntry } from '../types'
import { Volume2, Mic } from 'lucide-react'

interface TranscriptPanelProps {
  entries: TranscriptEntry[]
  interimText: string
  currentSpeaker: 'interviewer' | 'candidate'
  candidateName: string
}

const TranscriptPanel = React.forwardRef<HTMLDivElement, TranscriptPanelProps>(
  ({ entries, interimText, currentSpeaker, candidateName }, ref) => {
    return (
      <div className="ws-panel ws-transcript-panel" style={{ background: 'transparent', height: '100%' }}>
        <div className="ws-transcript-body" style={{ padding: '16px' }}>
          {entries.length === 0 && !interimText && (
            <div className="ws-transcript-empty">
              Start speaking to capture the conversation
            </div>
          )}
          {entries.map((entry, idx) => (
            <div key={idx} className="ws-transcript-msg" style={{ padding: '8px 0', border: 'none', background: 'transparent' }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ marginTop: 3, color: entry.speaker === 'interviewer' ? '#ef4444' : '#64748b' }}>
                  {entry.speaker === 'interviewer' ? <Volume2 size={14} /> : <Mic size={14} />}
                </div>
                <div style={{ flex: 1, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <span style={{ fontWeight: 600, color: entry.speaker === 'interviewer' ? '#ef4444' : '#94a3b8', marginRight: 4 }}>
                    {entry.speaker === 'interviewer' ? 'Interviewer' : candidateName}:
                  </span>
                  {entry.text}
                </div>
              </div>
            </div>
          ))}
          {interimText && (
            <div className="ws-transcript-msg" style={{ padding: '8px 0', border: 'none', background: 'transparent', opacity: 0.6 }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <div style={{ marginTop: 3, color: currentSpeaker === 'interviewer' ? '#ef4444' : '#64748b' }}>
                  {currentSpeaker === 'interviewer' ? <Volume2 size={14} /> : <Mic size={14} />}
                </div>
                <div style={{ flex: 1, fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                  <span style={{ fontWeight: 600, color: currentSpeaker === 'interviewer' ? '#ef4444' : '#94a3b8', marginRight: 4 }}>
                    {currentSpeaker === 'interviewer' ? 'Interviewer' : candidateName}:
                  </span>
                  <span style={{ fontStyle: 'italic' }}>{interimText}...</span>
                </div>
              </div>
            </div>
          )}
          <div ref={ref} />
        </div>
      </div>
    )
  }
)

TranscriptPanel.displayName = 'TranscriptPanel'
export default TranscriptPanel
