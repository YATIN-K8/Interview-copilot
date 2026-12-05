/**
 * MeetingControls — Bottom control bar for the interview room.
 * Provides media controls, speaker toggle, and manual question input.
 */

import { useState } from 'react'
import {
  Mic, MicOff, Video, VideoOff, Disc, Square, Subtitles, PhoneOff, MonitorUp,
  AlignLeft, Link, MessageCircle, Send, Users, Sparkles, Flag
} from 'lucide-react'

interface MeetingControlsProps {
  // Media
  micOn: boolean
  cameraOn: boolean
  isScreenSharing: boolean
  sttActive: boolean
  currentSpeaker: 'interviewer' | 'candidate'
  completing: boolean
  // Callbacks
  onToggleMic: () => void
  onToggleCamera: () => void
  onToggleScreenShare: () => void
  onToggleSTT: () => void
  onToggleSpeaker: () => void
  onComplete: () => void
  onTriggerCopilot: () => void
  // Question input
  manualQuestion: string
  onManualQuestionChange: (value: string) => void
  onSendManualQuestion: () => void
  // Flag
  flagReason: string
  onFlagReasonChange: (reason: string) => void
  onFlag: () => void
  flagStatus: string
}

const FLAG_REASONS = [
  { value: 'suspected_assistance', label: 'Suspected external assistance' },
  { value: 'contradicts_resume', label: 'Contradicts resume claim' },
  { value: 'inconsistent_seniority', label: 'Inconsistent seniority' },
  { value: 'other', label: 'Other observation' },
]

export default function MeetingControls({
  micOn, cameraOn, isScreenSharing, sttActive, currentSpeaker, completing,
  onToggleMic, onToggleCamera, onToggleScreenShare, onToggleSTT, onToggleSpeaker, onComplete, onTriggerCopilot,
  manualQuestion, onManualQuestionChange, onSendManualQuestion,
  flagReason, onFlagReasonChange, onFlag, flagStatus
}: MeetingControlsProps) {
  
  const [showFlagMenu, setShowFlagMenu] = useState(false)

  return (
    <div className="ir-controls-bar">
      {/* Left: empty spacer or optional branding */}
      <div style={{ width: 120 }}></div>

      {/* Center: media controls */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '0 16px' }}>
        <button
          className={`ir-ctrl-btn-icon ${micOn ? 'active' : 'muted'}`}
          onClick={onToggleMic}
          title={micOn ? 'Mute mic' : 'Unmute mic'}
        >
          {micOn ? <Mic size={20} /> : <MicOff size={20} />}
        </button>
        <button
          className={`ir-ctrl-btn-icon ${cameraOn ? 'active' : 'muted'}`}
          onClick={onToggleCamera}
          title={cameraOn ? 'Turn off camera' : 'Turn on camera'}
        >
          {cameraOn ? <Video size={20} /> : <VideoOff size={20} />}
        </button>
        <button
          className={`ir-ctrl-btn ${isScreenSharing ? 'recording' : ''}`}
          onClick={onToggleScreenShare}
          title={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
          style={{ 
            height: 40,
            padding: '0 16px',
            borderRadius: 9999,
            fontSize: 12, 
            fontWeight: 800, 
            letterSpacing: '0.05em',
            borderColor: isScreenSharing ? 'rgba(16, 185, 129, 0.3)' : 'var(--border)',
            background: isScreenSharing ? 'rgba(16, 185, 129, 0.1)' : 'var(--bg-elevated)',
            color: isScreenSharing ? '#10b981' : 'var(--text-secondary)',
            display: 'flex',
            flexDirection: 'row',
            gap: 8,
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <MonitorUp size={16} />
          SHARE SCREEN
        </button>
        <button
          className={`ir-ctrl-btn-icon ${sttActive ? 'active' : ''}`}
          onClick={onToggleSTT}
          title={sttActive ? 'Stop transcription' : 'Start transcription'}
        >
          <Subtitles size={20} />
        </button>

        {/* Flag Button with Popup */}
        <div style={{ position: 'relative' }}>
          <button
            className={`ir-ctrl-btn-icon ${showFlagMenu ? 'active' : ''}`}
            onClick={() => setShowFlagMenu(!showFlagMenu)}
            title="Flag Candidate"
          >
            <Flag size={20} />
          </button>
          {showFlagMenu && (
            <div style={{ 
              position: 'absolute', bottom: 'calc(100% + 14px)', left: '50%', transform: 'translateX(-50%)', 
              background: '#18181b', border: '1px solid rgba(160, 154, 247, 0.2)', borderRadius: '12px', 
              padding: '6px', width: 260, zIndex: 100, boxShadow: '0 10px 30px rgba(0,0,0,0.5)' 
            }}>
              {FLAG_REASONS.map(r => (
                <button
                  key={r.value}
                  onClick={() => {
                    onFlagReasonChange(r.value)
                    onFlag()
                    setShowFlagMenu(false)
                  }}
                  style={{ 
                    display: 'flex', alignItems: 'center', width: '100%', textAlign: 'left', 
                    padding: '10px 14px', background: 'none', border: 'none', 
                    color: '#e2e8f0', fontSize: 13, borderRadius: '8px', cursor: 'pointer',
                    transition: 'all 0.2s ease', whiteSpace: 'nowrap'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = 'rgba(160, 154, 247, 0.15)'
                    e.currentTarget.style.color = '#fff'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = 'none'
                    e.currentTarget.style.color = '#e2e8f0'
                  }}
                >
                  <Flag size={14} style={{ marginRight: 10, opacity: 0.7 }} />
                  {r.label}
                </button>
              ))}
            </div>
          )}
          {flagStatus && !showFlagMenu && (
            <div style={{ position: 'absolute', top: '-24px', left: '50%', transform: 'translateX(-50%)', fontSize: 10, color: '#f59e0b', whiteSpace: 'nowrap' }}>
              Flagged!
            </div>
          )}
        </div>

        <button
          className="ir-ctrl-btn-icon end-call"
          onClick={onComplete}
          disabled={completing}
          title="End Interview"
        >
          {completing ? <div className="spinner" style={{ width: 20, height: 20 }} /> : <PhoneOff size={20} />}
        </button>
      </div>

      {/* Right: Ask question bar */}
      <div className="ir-ask-bar">
        <span style={{ opacity: 0.5, display: 'flex' }}><Sparkles size={16} /></span>
        <input
          type="text"
          placeholder="Ask a question..."
          value={manualQuestion}
          onChange={e => onManualQuestionChange(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && onSendManualQuestion()}
        />
        <button
          onClick={onSendManualQuestion}
          style={{ background: 'none', border: 'none', color: '#818cf8', cursor: 'pointer', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <Send size={14} /> Send
        </button>
      </div>
    </div>
  )
}
