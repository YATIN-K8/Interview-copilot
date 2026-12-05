/**
 * MeetingPanel — Native WebRTC video via LiveKit SDK.
 *
 * ZERO IFRAMES. LiveKit renders video tracks directly into
 * our own <video> elements inside our custom React UI.
 */

import { useEffect, useCallback } from 'react'
import { useMeeting } from '../contexts/MeetingContext'
import {
  LiveKitRoom,
  VideoTrack,
  AudioTrack,
  useParticipants,
  useTracks,
  useRoomContext,
  useLocalParticipant,
} from '@livekit/components-react'
import { Track, RoomEvent } from 'livekit-client'
import { Video, VideoOff, Mic, MicOff, Users, Pin, PinOff } from 'lucide-react'
import { useState, useRef } from 'react'

/* ─── Inner component: renders actual video tiles ─── */
function VideoGrid() {
  const participants = useParticipants()
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.Microphone, withPlaceholder: false },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  )

  const room = useRoomContext()
  const { localParticipant } = useLocalParticipant()
  const { state: meetingState } = useMeeting()

  // Separate camera tracks by participant
  const cameraTracks = tracks.filter(
    t => t.source === Track.Source.Camera
  )

  // Audio tracks — we render these invisibly so we can hear remote participants
  const audioTracks = tracks.filter(
    t => t.source === Track.Source.Microphone && t.participant?.identity !== localParticipant?.identity
  )

  const screenShareTracks = tracks.filter(
    t => t.source === Track.Source.ScreenShare
  )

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

  if (cameraTracks.length === 0) {
    return (
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--text-muted)', flexDirection: 'column', gap: 8
      }}>
        <Users size={32} style={{ opacity: 0.3 }} />
        <div style={{ fontSize: 13 }}>Waiting for participants...</div>
      </div>
    )
  }

  const isSingle = cameraTracks.length === 1 && screenShareTracks.length === 0
  const totalTracks = cameraTracks.length + screenShareTracks.length
  
  // If no track is manually pinned, but we have multiple tracks, default pin the screen share or the remote participant
  const actualPinnedId = pinnedId || (totalTracks > 1 ? (screenShareTracks[0]?.participant?.identity || cameraTracks.find(t => t.participant?.identity !== localParticipant?.identity)?.participant?.identity || null) : null)
  const gridStyle: React.CSSProperties = {
    flex: 1, display: 'grid',
    gridTemplateColumns: isSingle ? '1fr' : 'repeat(2, 1fr)',
    gridTemplateRows: totalTracks > 2 ? 'repeat(2, 1fr)' : '1fr',
    gap: 2,
    background: '#09090b',
    overflow: 'hidden',
    minHeight: 0,
  }

  return (
    <>
      <div className={`ws-meeting-grid ${actualPinnedId ? 'has-pinned' : ''}`} style={actualPinnedId ? { display: 'block', overflow: 'hidden' } : gridStyle}>
        {cameraTracks.map((trackRef) => {
          const participant = trackRef.participant
          const isLocal = participant?.isLocal || participant?.identity === localParticipant?.identity
          const actualPublication = isLocal && localParticipant ? localParticipant.getTrackPublication(Track.Source.Camera) : trackRef.publication
          const hasTrack = isLocal ? meetingState.isCameraOn : !!actualPublication?.track
          const id = participant?.identity || 'unknown'
          const isPinned = actualPinnedId === id
          const isUnpinned = actualPinnedId && !isPinned

          return (
            <div
              key={id}
              className={`ws-meeting-tile ${isPinned ? 'pinned' : isUnpinned ? 'unpinned' : ''}`}
              onMouseDown={isUnpinned ? handleMouseDown : undefined}
              style={{
                position: actualPinnedId ? 'absolute' : 'relative',
                background: '#111113',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 0,
                transform: isUnpinned ? `translate(${dragOffset.x}px, ${dragOffset.y}px)` : 'none',
                cursor: isUnpinned ? (isDragging ? 'grabbing' : 'grab') : 'default',
              }}
            >
              {hasTrack ? (
                <VideoTrack
                  trackRef={{ ...trackRef, publication: actualPublication } as any}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                    transform: isLocal ? 'rotateY(180deg)' : 'none'
                  }}
                />
              ) : (
                /* Placeholder when camera is off */
                <div className="ws-meeting-placeholder">
                  <div className="ws-meeting-avatar" style={{ width: 64, height: 64, fontSize: 26 }}>
                    {(participant?.name || participant?.identity || '?').charAt(0).toUpperCase()}
                  </div>
                  <div className="ws-meeting-name">
                    {participant?.name || participant?.identity || 'Unknown'}
                  </div>
                  <div className="ws-meeting-status" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <VideoOff size={12} /> Camera off
                  </div>
                </div>
              )}

              {/* Name label */}
              <div className="ws-meeting-label">
                {isLocal ? `${participant?.name || 'You'} (You)` : (participant?.name || participant?.identity || 'Participant')}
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
          const participant = trackRef.participant
          const hasTrack = !!trackRef.publication?.track
          const id = `screen-${participant?.identity || 'unknown'}`
          const isPinned = actualPinnedId === id || actualPinnedId === participant?.identity
          const isUnpinned = actualPinnedId && !isPinned

          return (
            <div
              key={id}
              className={`ws-meeting-tile ${isPinned ? 'pinned' : isUnpinned ? 'unpinned' : ''}`}
              onMouseDown={isUnpinned ? handleMouseDown : undefined}
              style={{
                position: actualPinnedId ? 'absolute' : 'relative',
                background: '#111113',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: 0,
                transform: isUnpinned ? `translate(${dragOffset.x}px, ${dragOffset.y}px)` : 'none',
                cursor: isUnpinned ? (isDragging ? 'grabbing' : 'grab') : 'default',
              }}
            >
              {hasTrack && (
                <VideoTrack
                  trackRef={trackRef as any}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                  }}
                />
              )}
              <div className="ws-meeting-label">
                {participant?.name || 'Screen Share'}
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

      {/* Invisible audio tracks so we hear remote participants */}
      {audioTracks.map((trackRef) => (
        trackRef.publication?.track ? (
          <AudioTrack
            key={trackRef.participant?.identity}
            trackRef={trackRef as any}
          />
        ) : null
      ))}
    </>
  )
}

/* ─── Mic/Camera sync component ─── */
function MediaSync() {
  const { state } = useMeeting()
  const { localParticipant } = useLocalParticipant()

  useEffect(() => {
    if (!localParticipant) return
    localParticipant.setMicrophoneEnabled(!state.isMuted)
  }, [state.isMuted, localParticipant])

  useEffect(() => {
    if (!localParticipant) return
    localParticipant.setCameraEnabled(state.isCameraOn)
  }, [state.isCameraOn, localParticipant])

  return null
}

/* ─── Main MeetingPanel ─── */
export default function MeetingPanel() {
  const { state, livekitToken, livekitUrl } = useMeeting()

  // Not connected — show placeholder
  if (!state.isConnected || !livekitToken || !livekitUrl) {
    return (
      <div className="ws-panel ws-meeting-panel">
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          color: 'var(--text-muted)', gap: 10, background: '#09090b',
        }}>
          {state.error ? (
            <>
              <VideoOff size={32} style={{ opacity: 0.3, color: 'var(--danger)' }} />
              <div style={{ fontSize: 13, color: 'var(--danger)' }}>{state.error}</div>
            </>
          ) : state.isConnected ? (
            <>
              <div className="spinner" style={{ width: 28, height: 28 }} />
              <div style={{ fontSize: 13 }}>Connecting to video...</div>
            </>
          ) : (
            <>
              <Video size={32} style={{ opacity: 0.2 }} />
              <div style={{ fontSize: 13 }}>Video will appear here</div>
            </>
          )}
        </div>
      </div>
    )
  }

  // Connected — render LiveKit room with native video
  return (
    <div className="ws-panel ws-meeting-panel" style={{ position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <MediaSync />
        <VideoGrid />

      {/* Connection status */}
      <div style={{
        position: 'absolute', top: 8, right: 8,
        display: 'flex', alignItems: 'center', gap: 6,
        padding: '3px 10px',
        background: 'rgba(0,0,0,0.6)',
        borderRadius: 'var(--radius-sm)',
        backdropFilter: 'blur(8px)',
        zIndex: 5,
      }}>
        <div style={{
          width: 6, height: 6, borderRadius: '50%',
          background: 'var(--success)',
          animation: 'status-pulse 2s ease-in-out infinite'
        }} />
        <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 500 }}>LiveKit</span>
      </div>
    </div>
  )
}
