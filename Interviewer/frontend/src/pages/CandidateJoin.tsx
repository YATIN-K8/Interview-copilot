/**
 * CandidateJoin — The page candidates open when they receive the interview link.
 * Uses LiveKit for native WebRTC video — no iframes.
 */

import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { apiClient } from '../api/client'
import { Sparkles, Mic, Video, VideoOff, MicOff, Loader2, PhoneOff, MessageSquare, Send, X, User, Pin, PinOff, MonitorUp } from 'lucide-react'
import {
  LiveKitRoom,
  VideoTrack,
  AudioTrack,
  useParticipants,
  useTracks,
  useLocalParticipant,
  useChat,
} from '@livekit/components-react'
import { Track } from 'livekit-client'

/* ─── Video Grid (same logic as interviewer side) ─── */
function CandidateVideoGrid() {
  const { localParticipant } = useLocalParticipant()
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.Microphone, withPlaceholder: false },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  )

  const cameraTracks = tracks.filter(t => t.source === Track.Source.Camera)
  const audioTracks = tracks.filter(
    t => t.source === Track.Source.Microphone && t.participant?.identity !== localParticipant?.identity
  )

  const screenShareTracks = tracks.filter(
    t => t.source === Track.Source.ScreenShare
  )

  const isSingle = cameraTracks.length === 1 && screenShareTracks.length === 0
  const totalTracks = cameraTracks.length + screenShareTracks.length

  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  const dragStart = useRef({ x: 0, y: 0, offsetX: 0, offsetY: 0 })
  const [isDragging, setIsDragging] = useState(false)

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true)
    dragStart.current = { x: e.clientX, y: e.clientY, offsetX: dragOffset.x, offsetY: dragOffset.y }
  }

  useEffect(() => {
    if (!isDragging) return
    const handleMouseMove = (e: MouseEvent) => {
      setDragOffset({
        x: dragStart.current.offsetX + (e.clientX - dragStart.current.x),
        y: dragStart.current.offsetY + (e.clientY - dragStart.current.y)
      })
    }
    const handleMouseUp = () => setIsDragging(false)
    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)
    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDragging])

  const actualPinnedId = pinnedId || (totalTracks > 1 ? (screenShareTracks[0]?.participant?.identity || cameraTracks.find(t => t.participant?.identity !== localParticipant?.identity)?.participant?.identity || null) : null)

  const gridStyle: React.CSSProperties = {
    flex: 1, display: 'grid',
    gridTemplateColumns: isSingle ? '1fr' : 'repeat(2, 1fr)',
    gridTemplateRows: totalTracks > 2 ? 'repeat(2, 1fr)' : '1fr',
    gap: 2, background: '#09090b', overflow: 'hidden', minHeight: 0,
  }

  return (
    <>
      <div className={`ws-meeting-grid ${actualPinnedId ? 'has-pinned' : ''}`} style={actualPinnedId ? { display: 'block', overflow: 'hidden', flex: 1, background: '#09090b', position: 'relative' } : gridStyle}>
        {cameraTracks.map((trackRef) => {
          const p = trackRef.participant
          const isLocal = p?.identity === localParticipant?.identity
          const actualPublication = isLocal && localParticipant ? localParticipant.getTrackPublication(Track.Source.Camera) : trackRef.publication
          const hasTrack = !!actualPublication?.track
          const id = p?.identity || 'unknown'
          const isPinned = actualPinnedId === id
          const isUnpinned = actualPinnedId && !isPinned
          
          return (
            <div key={id} 
              className={`ws-meeting-tile ${isPinned ? 'pinned' : isUnpinned ? 'unpinned' : ''}`}
              onMouseDown={isUnpinned ? handleMouseDown : undefined}
              style={{
                position: actualPinnedId ? 'absolute' : 'relative',
                background: '#111113', overflow: 'hidden',
                display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0,
                transform: isUnpinned ? `translate(${dragOffset.x}px, ${dragOffset.y}px)` : 'none',
                cursor: isUnpinned ? (isDragging ? 'grabbing' : 'grab') : 'default',
            }}>
              {hasTrack ? (
                <VideoTrack trackRef={{ ...trackRef, publication: actualPublication } as any} style={{
                  width: '100%', height: '100%', objectFit: 'cover',
                  transform: isLocal ? 'scaleX(-1)' : undefined,
                }} />
              ) : (
                <div style={{
                  display: 'flex', flexDirection: 'column', alignItems: 'center',
                  justifyContent: 'center', height: '100%', gap: 8, color: '#475569'
                }}>
                  <div style={{
                    width: 64, height: 64, borderRadius: '50%',
                    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    color: '#71717a', fontSize: 26, fontWeight: 700
                  }}>
                    {(p?.name || p?.identity || '?').charAt(0).toUpperCase()}
                  </div>
                  <div style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 500 }}>{p?.name || 'Participant'}</div>
                  <div style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <VideoOff size={12} /> Camera off
                  </div>
                </div>
              )}
              {/* Label */}
              <div className="ws-meeting-label">
                {isLocal ? `${p?.name || 'You'} (You)` : (p?.name || 'Interviewer')}
              </div>
              {/* Pin button */}
              <button 
                className="pin-button"
                onMouseDown={e => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  setPinnedId(pinnedId === id ? null : id)
                }}
              >
                {pinnedId === id ? <PinOff size={14} /> : <Pin size={14} />}
              </button>
            </div>
          )
        })}

        {/* Screen Share Tracks */}
        {screenShareTracks.map((trackRef) => {
          const p = trackRef.participant
          const hasTrack = !!trackRef.publication?.track
          const id = `screen-${p?.identity || 'unknown'}`
          const isPinned = actualPinnedId === id || actualPinnedId === p?.identity
          const isUnpinned = actualPinnedId && !isPinned

          return (
            <div key={id} 
              className={`ws-meeting-tile ${isPinned ? 'pinned' : isUnpinned ? 'unpinned' : ''}`}
              onMouseDown={isUnpinned ? handleMouseDown : undefined}
              style={{
                position: actualPinnedId ? 'absolute' : 'relative',
                background: '#111113', overflow: 'hidden',
                display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 0,
                transform: isUnpinned ? `translate(${dragOffset.x}px, ${dragOffset.y}px)` : 'none',
                cursor: isUnpinned ? (isDragging ? 'grabbing' : 'grab') : 'default',
            }}>
              {hasTrack && (
                <VideoTrack trackRef={trackRef as any} style={{
                  width: '100%', height: '100%', objectFit: 'contain',
                }} />
              )}
              <div className="ws-meeting-label">
                {p?.name || 'Screen Share'}
              </div>
              <button 
                className="pin-button"
                onMouseDown={e => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  setPinnedId(pinnedId === id ? null : id)
                }}
              >
                {pinnedId === id ? <PinOff size={14} /> : <Pin size={14} />}
              </button>
            </div>
          )
        })}
      </div>
      {/* Remote audio */}
      {audioTracks.map((trackRef) => (
        trackRef.publication?.track ? (
          <AudioTrack key={trackRef.participant?.identity} trackRef={trackRef as any} />
        ) : null
      ))}
    </>
  )
}

/* ─── Candidate Chat ─── */
function CandidateChat({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) {
  const { chatMessages, send, isSending } = useChat()
  const [msg, setMsg] = useState('')
  const [width, setWidth] = useState(320)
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

  const handleSend = async () => {
    if (!msg.trim() || isSending) return
    try {
      await send(msg)
      setMsg('')
    } catch (e) {
      console.error("Failed to send message:", e)
    }
  }

  return (
    <div style={{
      width: width, background: '#1C1C20', borderLeft: '1px solid #33333C',
      display: isOpen ? 'flex' : 'none', flexDirection: 'column', height: '100%', flexShrink: 0,
      position: 'relative'
    }}>
      {/* Resizer Handle */}
      <div 
        onMouseDown={handleMouseDown}
        style={{
          position: 'absolute', top: 0, bottom: 0, left: -4, width: 8, cursor: 'col-resize', zIndex: 10
        }}
      />
      <div style={{
        padding: '16px', borderBottom: '1px solid #33333C',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between'
      }}>
        <div style={{ fontWeight: 600, fontSize: 14, color: '#e2e8f0', display: 'flex', alignItems: 'center', gap: 6 }}>
          <MessageSquare size={16} /> Meeting Chat
        </div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {chatMessages.length === 0 ? (
          <div style={{ margin: 'auto', color: '#64748b', fontSize: 13, textAlign: 'center' }}>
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
                    <span style={{ fontSize: 12, fontWeight: 600, color: '#e2e8f0' }}>{isLocal ? 'You' : (c.from?.name || 'Unknown')}</span>
                    <span style={{ fontSize: 10, color: '#64748b' }}>{timeStr}</span>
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

      <div style={{ padding: '12px 16px', borderTop: '1px solid #33333C', background: '#1C1C20' }}>
        <div style={{ display: 'flex', background: '#232328', borderRadius: 24, padding: '4px 4px 4px 16px', alignItems: 'center', border: '1px solid #33333C' }}>
          <input 
            type="text" 
            placeholder="Send a message..." 
            value={msg}
            onChange={e => setMsg(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            style={{ flex: 1, background: 'none', border: 'none', color: '#e2e8f0', fontSize: 13, outline: 'none' }} 
          />
          <button onClick={handleSend} disabled={isSending || !msg.trim()} style={{ 
            background: msg.trim() ? '#9ab4f7' : 'transparent', border: 'none', 
            color: msg.trim() ? 'white' : '#475569', cursor: msg.trim() ? 'pointer' : 'default', 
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

/* ─── Candidate Controls Bar ─── */
function CandidateControls({ onLeave, chatOpen, setChatOpen }: { onLeave: () => void, chatOpen: boolean, setChatOpen: (v: boolean) => void }) {
  const { localParticipant } = useLocalParticipant()
  const [micOn, setMicOn] = useState(false)
  const [camOn, setCamOn] = useState(false)

  const [screenOn, setScreenOn] = useState(false)

  useEffect(() => {
    if (!localParticipant) return
    const handleTrackUnpublished = (track: any) => {
      if (track.source === 'screen_share') {
        setScreenOn(false)
      }
    }
    localParticipant.on('localTrackUnpublished', handleTrackUnpublished)
    return () => { localParticipant.off('localTrackUnpublished', handleTrackUnpublished) }
  }, [localParticipant])

  const toggleMic = () => {
    const next = !micOn
    localParticipant.setMicrophoneEnabled(next).catch(console.error)
    setMicOn(next)
  }

  const toggleCam = () => {
    const next = !camOn
    localParticipant.setCameraEnabled(next).catch(console.error)
    setCamOn(next)
  }

  const toggleScreen = async () => {
    try {
      const next = !screenOn
      await localParticipant.setScreenShareEnabled(next, {
        resolution: { width: 1920, height: 1080, frameRate: 30 }
      }, {
        videoEncoding: { maxBitrate: 5000000, maxFramerate: 30 }
      })
      setScreenOn(next)
    } catch (e) {
      console.error('Screen share error:', e)
      setScreenOn(false)
    }
  }

  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12,
      padding: '14px 24px', borderTop: '1px solid rgba(255,255,255,0.06)',
      background: 'rgba(255,255,255,0.02)', flexShrink: 0,
    }}>
      <button onClick={toggleMic} style={{
        width: 44, height: 44, borderRadius: '50%', border: 'none', cursor: 'pointer',
        background: micOn ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.2)',
        color: micOn ? '#e2e8f0' : '#f87171',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.2s',
      }}>
        {micOn ? <Mic size={18} /> : <MicOff size={18} />}
      </button>

      <button onClick={toggleCam} style={{
        width: 44, height: 44, borderRadius: '50%', border: 'none', cursor: 'pointer',
        background: camOn ? 'rgba(255,255,255,0.08)' : 'rgba(239,68,68,0.2)',
        color: camOn ? '#e2e8f0' : '#f87171',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.2s',
      }}>
        {camOn ? <Video size={18} /> : <VideoOff size={18} />}
      </button>

      <button onClick={toggleScreen} style={{
        width: 44, height: 44, borderRadius: '50%', border: 'none', cursor: 'pointer',
        background: screenOn ? 'rgba(16,185,129,0.2)' : 'rgba(255,255,255,0.08)',
        color: screenOn ? '#10b981' : '#e2e8f0',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.2s',
      }}>
        <MonitorUp size={18} />
      </button>

      <button onClick={() => setChatOpen(!chatOpen)} style={{
        width: 44, height: 44, borderRadius: '50%', border: 'none', cursor: 'pointer',
        background: chatOpen ? 'rgba(160,154,247,0.2)' : 'rgba(255,255,255,0.08)',
        color: chatOpen ? '#9ab4f7' : '#e2e8f0',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.2s',
      }}>
        <MessageSquare size={18} />
      </button>

      <button onClick={onLeave} style={{
        width: 52, height: 52, borderRadius: '50%', border: 'none', cursor: 'pointer',
        background: '#ef4444', color: 'white',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'all 0.2s',
      }}>
        <PhoneOff size={20} />
      </button>
    </div>
  )
}

/* ─── Main CandidateJoin Page ─── */
export default function CandidateJoin() {
  const { candidateId } = useParams<{ candidateId: string }>()
  const [status, setStatus] = useState<'ready' | 'loading' | 'joined' | 'error' | 'left'>('ready')
  const [candidateName, setCandidateName] = useState('Leo')
  const [livekitToken, setLivekitToken] = useState<string | null>(null)
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null)
  const [chatOpen, setChatOpen] = useState(false)

  const handleJoin = async () => {
    if (!candidateName.trim()) return
    setStatus('loading')

    try {
      const { token, livekit_url } = await apiClient.getMeetingToken(
        candidateId!,
        candidateName.trim(),
        false
      )
      setLivekitToken(token)
      setLivekitUrl(livekit_url)
      setStatus('joined')
    } catch (e) {
      console.error(e)
      setStatus('error')
    }
  }

  const handleLeave = () => {
    setLivekitToken(null)
    setLivekitUrl(null)
    setStatus('left')
  }

  return (
    <div style={{
      width: '100vw', height: '100vh', background: '#09090b',
      display: 'flex', flexDirection: 'column', overflow: 'hidden'
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '14px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)',
        background: 'rgba(255,255,255,0.02)', flexShrink: 0
      }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8,
          background: 'linear-gradient(135deg, #9ab4f7, #6f93ef)',
          display: 'flex', alignItems: 'center', justifyContent: 'center'
        }}>
          <Sparkles size={16} color="white" />
        </div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 700, color: '#e2e8f0' }}>Antifirm Interview</div>
          <div style={{ fontSize: 11, color: '#64748b' }}>Secure video session</div>
        </div>
        {status === 'joined' && (
          <div style={{
            marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6,
            padding: '3px 10px', background: 'rgba(16,185,129,0.1)',
            border: '1px solid rgba(16,185,129,0.2)', borderRadius: 20,
          }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#10b981', animation: 'status-pulse 2s ease-in-out infinite' }} />
            <span style={{ fontSize: 11, color: '#10b981', fontWeight: 500 }}>Connected</span>
          </div>
        )}
      </div>

      {status === 'joined' && livekitToken && livekitUrl ? (
        /* ─── Native LiveKit Video Room ─── */
        <LiveKitRoom
          serverUrl={livekitUrl}
          token={livekitToken}
          connect={true}
          video={false}
          audio={false}
          style={{ display: 'flex', flexDirection: 'column', flex: 1, background: '#09090b', minHeight: 0 }}
        >
          <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
            <CandidateVideoGrid />
            <CandidateChat isOpen={chatOpen} onClose={() => setChatOpen(false)} />
          </div>
          <CandidateControls onLeave={handleLeave} chatOpen={chatOpen} setChatOpen={setChatOpen} />
        </LiveKitRoom>
      ) : status === 'left' ? (
        /* Left the meeting */
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ textAlign: 'center', color: '#64748b' }}>
            <div style={{ fontSize: 48, marginBottom: 16, opacity: 0.3 }}>👋</div>
            <div style={{ fontSize: 18, fontWeight: 600, color: '#e2e8f0', marginBottom: 8 }}>Interview ended</div>
            <div style={{ fontSize: 13 }}>Thank you for your time. You can close this tab.</div>
          </div>
        </div>
      ) : (
        /* ─── Pre-join lobby ─── */
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{
            width: 420, padding: 40,
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.06)',
            borderRadius: 16, textAlign: 'center'
          }}>
            <div style={{
              width: 64, height: 64, borderRadius: '50%', margin: '0 auto 20px',
              background: 'linear-gradient(135deg, #9ab4f7, #6f93ef)',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Video size={28} color="white" />
            </div>

            <h1 style={{ fontSize: 22, fontWeight: 700, color: '#e2e8f0', marginBottom: 8 }}>
              Join Interview
            </h1>
            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 28, lineHeight: 1.5 }}>
              Enter your name to join the video interview session.
              <br />Make sure your camera and microphone are enabled.
            </p>

            {status === 'loading' ? (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#9ab4f7' }}>
                <Loader2 size={18} style={{ animation: 'spin 1s linear infinite' }} />
                <span style={{ fontSize: 13 }}>Connecting...</span>
              </div>
            ) : status === 'error' ? (
              <div style={{ color: '#ef4444', fontSize: 13, marginBottom: 16 }}>
                Failed to connect. Please refresh and try again.
              </div>
            ) : null}

            {(status === 'ready' || status === 'error') && (
              <>
                <input
                  type="text"
                  placeholder="Your full name"
                  value={candidateName}
                  onChange={e => setCandidateName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleJoin()}
                  autoFocus
                  style={{
                    width: '100%', padding: '12px 16px', fontSize: 14,
                    background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 10, color: '#e2e8f0', outline: 'none',
                    marginBottom: 16, boxSizing: 'border-box'
                  }}
                />
                <button
                  onClick={handleJoin}
                  disabled={!candidateName.trim()}
                  style={{
                    width: '100%', padding: '12px 0', fontSize: 14, fontWeight: 700,
                    background: candidateName.trim() ? 'linear-gradient(135deg, #9ab4f7, #6f93ef)' : 'rgba(255,255,255,0.05)',
                    color: candidateName.trim() ? 'white' : '#475569',
                    border: 'none', borderRadius: 10,
                    cursor: candidateName.trim() ? 'pointer' : 'not-allowed',
                    transition: 'all 0.2s ease',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8
                  }}
                >
                  <Mic size={16} /> Join Meeting
                </button>
                <div style={{ marginTop: 20, display: 'flex', justifyContent: 'center', gap: 16, fontSize: 11, color: '#475569' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e' }} />
                    Encrypted
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e' }} />
                    No iframes
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes status-pulse {
          0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(16,185,129,0.4); }
          50% { opacity: 0.7; box-shadow: 0 0 0 4px rgba(16,185,129,0); }
        }
      `}</style>
    </div>
  )
}
