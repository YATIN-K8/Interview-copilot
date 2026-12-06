/**
 * CopilotPanel — AI Copilot sidebar for the interview room.
 * Displays section tabs, AI-generated follow-up suggestions, and flag controls.
 */

import type { SuggestedQuestion, TranscriptEntry } from '../types'
import TranscriptPanel from './TranscriptPanel'
import { Flag, ChevronUp, ChevronDown, MessageSquare, Lightbulb, Users, Send, User } from 'lucide-react'
import { useState, useRef, useEffect } from 'react'
import { useChat } from '@livekit/components-react'

function LiveKitChatBox() {
  const { chatMessages, send, isSending } = useChat()
  const [msg, setMsg] = useState('')

  const handleSend = async () => {
    if (!msg.trim() || isSending) return
    try {
      await send(msg)
      setMsg('')
    } catch (e: any) {
      console.error("Failed to send message:", e)
      alert("Failed to send message. Please refresh the page. Error: " + e.message)
    }
  }

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0', height: '100%', background: 'var(--bg-panel)' }}>
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {chatMessages.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', fontSize: 13, textAlign: 'center' }}>
            No messages yet. Say hi!
          </div>
        ) : (
          chatMessages.map((c, i) => {
            const isLocal = c.from?.isLocal
            const timeStr = new Date(c.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            return (
              <div key={i} style={{ display: 'flex', gap: 10, flexDirection: isLocal ? 'row-reverse' : 'row' }}>
                <div style={{
                  width: 28, height: 28, borderRadius: '50%', background: isLocal ? '#9ab4f7' : 'rgba(160, 154, 247, 0.3)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', color: isLocal ? '#fff' : '#e2e8f0',
                  flexShrink: 0, marginTop: 2
                }}>
                  <User size={14} />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: isLocal ? 'flex-end' : 'flex-start', maxWidth: '75%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{isLocal ? 'You' : (c.from?.name || 'Unknown')}</span>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{timeStr}</span>
                  </div>
                  <div style={{
                    background: isLocal ? '#9ab4f7' : 'rgba(160, 154, 247, 0.3)',
                    color: isLocal ? '#fff' : '#e2e8f0',
                    padding: '8px 12px', borderRadius: 12, fontSize: 13,
                    borderTopRightRadius: isLocal ? 2 : 12, borderTopLeftRadius: !isLocal ? 2 : 12,
                    lineHeight: 1.4, wordBreak: 'break-word', boxShadow: '0 1px 2px rgba(0,0,0,0.1)'
                  }}>
                    {c.message}
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
      <div style={{ padding: '12px 16px', borderTop: '1px solid var(--border)', background: 'var(--bg-panel)' }}>
        <div style={{ display: 'flex', background: 'rgba(255,255,255,0.03)', borderRadius: 24, padding: '4px 4px 4px 16px', alignItems: 'center', border: '1px solid var(--border)' }}>
          <input 
            type="text" 
            placeholder="Send a message..." 
            value={msg}
            onChange={e => setMsg(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            style={{ flex: 1, background: 'none', border: 'none', color: 'var(--text-primary)', fontSize: 13, outline: 'none' }} 
          />
          <button onClick={handleSend} disabled={isSending || !msg.trim()} style={{ 
            background: msg.trim() ? 'var(--accent)' : 'transparent', border: 'none', 
            color: msg.trim() ? 'white' : 'var(--text-muted)', cursor: msg.trim() ? 'pointer' : 'default', 
            display: 'flex', alignItems: 'center', justifyContent: 'center', width: 32, height: 32, borderRadius: '50%',
            transition: 'all 0.2s'
          }}>
            <Send size={14} style={{ marginLeft: msg.trim() ? -2 : 0 }} />
          </button>
        </div>
      </div>
    </div>
  )
}

interface CopilotPanelProps {
  collapsed: boolean
  onToggleCollapse: () => void
  sttActive: boolean
  currentSection: string
  onSectionChange: (section: string) => void
  suggestions: SuggestedQuestion[]
  loadingSuggestions: boolean
  onUseSuggestion: (questionText: string) => void
  onTriggerCopilot: () => void
  onToggleSpeaker: () => void
  transcript: TranscriptEntry[]
  interimText: string
  currentSpeaker: 'interviewer' | 'candidate'
  candidateName: string
  transcriptEndRef: React.RefObject<HTMLDivElement>
  activeTab: 'transcript' | 'suggestions' | 'chat'
  onTabChange: (tab: 'transcript' | 'suggestions' | 'chat') => void
}

export default function CopilotPanel({
  collapsed, onToggleCollapse, sttActive,
  currentSection, onSectionChange,
  suggestions, loadingSuggestions, onUseSuggestion, onTriggerCopilot, onToggleSpeaker,
  transcript, interimText, currentSpeaker, candidateName, transcriptEndRef,
  activeTab, onTabChange
}: CopilotPanelProps) {
  const [width, setWidth] = useState(544)
  const isResizing = useRef(false)

  const handleMouseDown = (e: React.MouseEvent) => {
    isResizing.current = true
    e.preventDefault()
  }

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing.current) return
      const newWidth = window.innerWidth - e.clientX
      const maxW = window.innerWidth * 0.35
      setWidth(Math.max(300, Math.min(newWidth, maxW)))
    }
    const handleMouseUp = () => {
      isResizing.current = false
    }
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [])

  return (
    <div className={`ir-copilot-panel ${collapsed ? 'collapsed' : ''}`} style={collapsed ? undefined : { width, flex: `0 0 ${width}px` }}>
      {/* Resizer Handle */}
      {!collapsed && (
        <div 
          onMouseDown={handleMouseDown}
          style={{
            position: 'absolute', top: 0, bottom: 0, left: -4, width: 8, cursor: 'col-resize', zIndex: 10
          }}
        />
      )}
      <div className="ir-copilot-header">
        <span className="ir-copilot-title">Interview Copilot</span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            className="ir-ctrl-btn"
            onClick={onToggleSpeaker}
            style={{ fontSize: 10, padding: '2px 8px', height: 'auto', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)' }}
            title="Toggle who is speaking for STT labeling"
          >
            <Users size={12} style={{ marginRight: 4 }} /> {currentSpeaker === 'interviewer' ? 'INT' : 'CAND'}
          </button>
          <span className="ir-status-pill" style={{ padding: '2px 10px', fontSize: 11 }}>
            <span className={`ir-status-dot ${sttActive ? '' : 'inactive'}`} style={{ width: 6, height: 6 }} />
            {sttActive ? 'listening' : 'paused'}
          </span>
          <button
            onClick={onToggleCollapse}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
          >
            {collapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0, overflow: 'hidden' }}>
          
          <div style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
            <button 
              className={`ir-section-tab ${activeTab === 'transcript' ? 'active' : ''}`}
              onClick={() => onTabChange('transcript')}
              style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <MessageSquare size={14} /> Transcript
            </button>
            <button 
              className={`ir-section-tab ${activeTab === 'suggestions' ? 'active' : ''}`}
              onClick={() => onTabChange('suggestions')}
              style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Lightbulb size={14} /> Follow Up's
              {suggestions.length > 0 && (
                <span style={{ background: 'var(--accent)', color: 'white', fontSize: 9, padding: '1px 5px', borderRadius: 10, marginLeft: 4 }}>
                  {suggestions.length}
                </span>
              )}
            </button>
            <button 
              className={`ir-section-tab ${activeTab === 'chat' ? 'active' : ''}`}
              onClick={() => onTabChange('chat')}
              style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <MessageSquare size={14} /> Chat
            </button>
          </div>

          <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            {activeTab === 'transcript' && (
              <TranscriptPanel
                ref={transcriptEndRef}
                entries={transcript}
                interimText={interimText}
                currentSpeaker={currentSpeaker}
                candidateName={candidateName}
              />
            )}
            {activeTab === 'suggestions' && (
              <div style={{ flex: 1, overflowY: 'auto', padding: '0 4px' }}>
                {loadingSuggestions ? (
                  <div style={{ textAlign: 'center', padding: 20 }}>
                    <div className="spinner" style={{ width: 20, height: 20, margin: '0 auto 8px' }} />
                    <div style={{ fontSize: 12, color: '#64748b' }}>Analyzing transcript...</div>
                  </div>
                ) : suggestions.length > 0 ? (
                  suggestions.map((s, idx) => (
                    <div key={idx} className="ir-copilot-suggestion" onClick={() => onUseSuggestion(s.question)}>
                      <div className="sg-type">Follow Up · Priority {s.priority}</div>
                      <div className="sg-text">"{s.question}"</div>
                    </div>
                  ))
                ) : (
                  <div style={{ textAlign: 'center', padding: 20, color: '#475569', fontSize: 12 }}>
                    <div style={{ marginBottom: 12 }}>
                      {transcript.length === 0
                        ? 'Start the interview to get AI follow-up suggestions'
                        : 'Generate AI follow-up questions based on the transcript.'}
                    </div>
                    <button 
                      onClick={onTriggerCopilot} 
                      disabled={transcript.length === 0}
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: 12, borderRadius: 6, opacity: transcript.length === 0 ? 0.5 : 1 }}
                    >
                      Generate Follow Up's
                    </button>
                  </div>
                )}
              </div>
            )}
            <div style={{ display: activeTab === 'chat' ? 'flex' : 'none', flex: 1, flexDirection: 'column', height: '100%' }}>
              <LiveKitChatBox />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
