import React, { createContext, useContext, useState, useRef } from 'react'
import type { MeetingState, MeetingAdapter } from '../types'
import { apiClient } from '../api/client'

const MeetingContext = createContext<MeetingAdapter | undefined>(undefined)

export const useMeeting = () => {
  const context = useContext(MeetingContext)
  if (!context) throw new Error('useMeeting must be used within a MeetingProvider')
  return context
}

interface MeetingProviderProps {
  children: React.ReactNode
}

/**
 * MeetingProvider — Uses LiveKit for native WebRTC video.
 *
 * Flow:
 * 1. InterviewRoom/CandidateJoin calls joinRoom(roomId, name, role)
 * 2. We fetch a LiveKit JWT token from the backend
 * 3. The token + URL are stored in state
 * 4. MeetingPanel renders <LiveKitRoom> with those credentials
 * 5. LiveKit SDK handles all WebRTC — no iframes, ever.
 */
export function MeetingProvider({ children }: MeetingProviderProps) {
  const [state, setState] = useState<MeetingState>({
    isConnected: false,
    isMuted: true,
    isCameraOn: false,
    error: null,
    participants: []
  })

  const [livekitToken, setLivekitToken] = useState<string | null>(null)
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null)

  const localVideoRef = useRef<HTMLVideoElement | null>(null)

  const joinRoom = async (roomId: string, participantName: string, role: 'interviewer' | 'candidate') => {
    try {
      // Request a token from our backend
      const { token, livekit_url } = await apiClient.getMeetingToken(
        roomId,
        participantName,
        role === 'interviewer'
      )

      if (!token || !livekit_url) throw new Error('Incomplete video connection details')
      setLivekitToken(token)
      setLivekitUrl(livekit_url)

      setState({
        isConnected: true,
        isMuted: false,
        isCameraOn: true,
        error: null,
        participants: [{
          id: 'local',
          name: participantName,
          isLocal: true,
          stream: null,
          audioActive: true,
          videoActive: true
        }]
      })
    } catch (err) {
      console.error('Failed to get LiveKit token:', err)
      setState(prev => ({
        ...prev,
        error: 'Failed to connect to video service. Check backend logs.'
      }))
    }
  }

  const leaveRoom = async () => {
    setLivekitToken(null)
    setLivekitUrl(null)
    setState({
      isConnected: false,
      isMuted: false,
      isCameraOn: true,
      error: null,
      participants: []
    })
  }

  const toggleMic = () => {
    setState(prev => ({ ...prev, isMuted: !prev.isMuted }))
  }

  const toggleCamera = () => {
    setState(prev => ({ ...prev, isCameraOn: !prev.isCameraOn }))
  }

  const value: MeetingAdapter = {
    state,
    joinRoom,
    leaveRoom,
    toggleMic,
    toggleCamera,
    localVideoRef,
    livekitToken,
    livekitUrl
  }

  return (
    <MeetingContext.Provider value={value}>
      {children}
    </MeetingContext.Provider>
  )
}
