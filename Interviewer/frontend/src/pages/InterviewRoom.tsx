import { useEffect, useState, useRef, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { apiClient } from '../api/client'
import { CopilotPanel, MeetingControls, MeetingPanel, ResumePanel, TranscriptPanel } from '../components'
import { useMeeting } from '../contexts/MeetingContext'
import { Link, Check } from 'lucide-react'
import { LiveKitRoom, useLocalParticipant } from '@livekit/components-react'
import type { TranscriptEntry, SuggestedQuestion, CandidateFullData } from '../types'

function MediaSync({ isScreenSharing, isCameraOn, isMuted, onScreenShareStop, onCameraStop, onMicStop }: { isScreenSharing: boolean, isCameraOn: boolean, isMuted: boolean, onScreenShareStop: () => void, onCameraStop: () => void, onMicStop: () => void }) {
  const { localParticipant } = useLocalParticipant()
  
  useEffect(() => {
    if (localParticipant) {
      localParticipant.setScreenShareEnabled(isScreenSharing, {
        resolution: { width: 1920, height: 1080, frameRate: 30 }
      }, {
        videoEncoding: { maxBitrate: 5000000, maxFramerate: 30 }
      }).catch((err) => {
        console.error('Screen share error:', err)
        if (isScreenSharing) onScreenShareStop()
      })
      localParticipant.setCameraEnabled(isCameraOn).catch((err) => {
        console.error('Camera error:', err)
        if (isCameraOn) onCameraStop()
      })
      localParticipant.setMicrophoneEnabled(!isMuted).catch((err) => {
        console.error('Mic error:', err)
        if (!isMuted) onMicStop()
      })
    }
  }, [isScreenSharing, isCameraOn, isMuted, localParticipant, onScreenShareStop, onCameraStop, onMicStop])

  useEffect(() => {
    if (!localParticipant) return
    const handleTrackUnpublished = (track: any) => {
      if (track.source === 'screen_share') {
        onScreenShareStop()
      }
    }
    localParticipant.on('localTrackUnpublished', handleTrackUnpublished)
    return () => { localParticipant.off('localTrackUnpublished', handleTrackUnpublished) }
  }, [localParticipant, onScreenShareStop])

  return null
}

// Web Speech API types
interface SpeechRecognitionEvent {
  resultIndex: number
  results: SpeechRecognitionResultList
}

export default function InterviewRoom() {
  const { candidateId } = useParams<{ candidateId: string }>()
  const navigate = useNavigate()

  // Meeting context
  const { state: meetingState, joinRoom, leaveRoom, toggleMic, toggleCamera, livekitToken, livekitUrl } = useMeeting()

  // Data
  const [candidate, setCandidate] = useState<CandidateFullData | null>(null)
  const [interview, setInterview] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  // Controls
  const [isScreenSharing, setIsScreenSharing] = useState(false)
  const [sttActive, setSttActive] = useState(false)

  // Transcript
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([])
  const [interimText, setInterimText] = useState('')
  const [questionCount, setQuestionCount] = useState(0)
  const transcriptEndRef = useRef<HTMLDivElement>(null)

  // Speaker toggle
  const [currentSpeaker, setCurrentSpeaker] = useState<'interviewer' | 'candidate'>('interviewer')

  // Copilot & Panels
  const [suggestions, setSuggestions] = useState<SuggestedQuestion[]>([])
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)
  const [copilotCollapsed, setCopilotCollapsed] = useState(false)
  const [copilotTab, setCopilotTab] = useState<'transcript' | 'suggestions' | 'chat'>('transcript')
  const [resumeCollapsed, setResumeCollapsed] = useState(false)
  const [currentSection, setCurrentSection] = useState('common_core')

  // Flag
  const [flagReason, setFlagReason] = useState('suspected_assistance')
  const [flagStatus, setFlagStatus] = useState('')

  // Timer
  const [elapsed, setElapsed] = useState(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Manual question input
  const [manualQuestion, setManualQuestion] = useState('')

  // Speech recognition ref
  const recognitionRef = useRef<any>(null)

  // Completing
  const [completing, setCompleting] = useState(false)
  const [copied, setCopied] = useState(false)

  // ─── Initialize ───────────────────────────────────────
  useEffect(() => {
    const init = async () => {
      try {
        const [cData, intData] = await Promise.all([
          apiClient.getCandidateFull(candidateId!),
          apiClient.startInterview(candidateId!)
        ])
        const fullCandidate = cData as CandidateFullData
        setCandidate(fullCandidate)
        setInterview(intData)

        // Load existing transcript
        try {
          const existing = await apiClient.getInterview(candidateId!)
          if (existing?.transcript) {
            const parsed = parseExistingTranscript(existing.transcript)
            setTranscript(parsed)
            setQuestionCount(parsed.filter(e => e.speaker === 'interviewer').length)
          }
        } catch {}

        // Join room using MeetingProvider
        await joinRoom(candidateId!, 'Interviewer', 'interviewer')

        setLoading(false)
      } catch (err) {
        console.error(err)
        setLoading(false)
      }
    }
    void init()
  }, [candidateId])

  // Timer & clean up on unmount
  useEffect(() => {
    if (loading) return
    timerRef.current = setInterval(() => setElapsed(e => e + 1), 1000)
    return () => {
      leaveRoom()
      if (timerRef.current) clearInterval(timerRef.current)
      stopSTT()
    }
  }, [loading])

  // Auto-scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [transcript, interimText])

  // ─── Speech-to-Text ──────────────────────────────────
  const startSTT = useCallback(() => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SpeechRecognition) { alert('Speech recognition not supported. Use Chrome or Edge.'); return }

    const recognition = new SpeechRecognition()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = 'en-US'

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = '', finalText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) finalText += result[0].transcript
        else interim += result[0].transcript
      }
      if (finalText.trim()) {
        const newEntry: TranscriptEntry = {
          speaker: currentSpeaker, text: finalText.trim(),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          questionNum: currentSpeaker === 'interviewer' ? questionCount + 1 : undefined
        }
        setTranscript(prev => [...prev, newEntry])
        if (currentSpeaker === 'interviewer') setQuestionCount(q => q + 1)
        setInterimText('')
        
        // Publish event to DB event log
        if (interview?.id) {
          apiClient.publishEvent(interview.id, 'transcript_segment', {
            speaker: currentSpeaker,
            text: finalText.trim()
          }).catch(console.error)
        }

        if (currentSpeaker === 'candidate') void triggerCopilot([...transcript, newEntry])
      }
      if (interim) setInterimText(interim)
    }

    recognition.onerror = (e: any) => {
      console.warn('STT error:', e.error)
      if (e.error !== 'no-speech') setSttActive(false)
    }
    recognition.onend = () => { if (sttActive) { try { recognition.start() } catch {} } }
    recognition.start(); recognitionRef.current = recognition; setSttActive(true)
  }, [currentSpeaker, questionCount, transcript, sttActive, meetingState, interview])

  const stopSTT = () => {
    recognitionRef.current?.stop(); recognitionRef.current = null
    setSttActive(false); setInterimText('')
  }

  const toggleSTT = () => { if (sttActive) stopSTT(); else startSTT() }

  // ─── Copilot ──────────────────────────────────────────
  const triggerCopilot = async (entries: TranscriptEntry[]) => {
    if (!interview) return
    setLoadingSuggestions(true)
    const transcriptText = entries.map(e =>
      e.speaker === 'interviewer' ? `Interviewer: ${e.text}` : `Candidate: ${e.text}`
    ).join('\n')
    const lastCandidate = entries.filter(e => e.speaker === 'candidate').pop()
    try {
      const res = await apiClient.getSuggestions(interview.id, {
        current_section: currentSection, transcript: transcriptText, latest_answer: lastCandidate?.text
      })
      setSuggestions(res.suggestions || [])
    } catch (err) { console.error('Copilot error:', err) }
    setLoadingSuggestions(false)
  }

  // ─── Manual question send ─────────────────────────────
  const handleSendManualQuestion = () => {
    const text = manualQuestion.trim()
    if (!text) return
    const entry: TranscriptEntry = {
      speaker: 'interviewer', text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      questionNum: questionCount + 1
    }
    setTranscript(prev => [...prev, entry]); setQuestionCount(q => q + 1); setManualQuestion('')

    if (interview?.id) {
      apiClient.publishEvent(interview.id, 'transcript_segment', {
        speaker: 'interviewer',
        text
      }).catch(console.error)
    }
  }

  const useSuggestion = (text: string) => {
    const entry: TranscriptEntry = {
      speaker: 'interviewer', text,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      questionNum: questionCount + 1
    }
    setTranscript(prev => [...prev, entry]); setQuestionCount(q => q + 1)

    if (interview?.id) {
      apiClient.publishEvent(interview.id, 'transcript_segment', {
        speaker: 'interviewer',
        text
      }).catch(console.error)
    }
  }

  // ─── Flag ─────────────────────────────────────────────
  const handleFlag = async () => {
    if (!interview) return
    const lastCandidate = [...transcript].reverse().find(e => e.speaker === 'candidate')
    const lastQuestion = [...transcript].reverse().find(e => e.speaker === 'interviewer')
    if (!lastCandidate) { setFlagStatus('No candidate answer to flag'); return }
    try {
      await apiClient.publishEvent(interview.id, 'interviewer_flag', {
        question: lastQuestion?.text || 'General',
        reason: flagReason,
        timestamp: new Date().toLocaleTimeString(),
        transcript_snapshot: lastCandidate.text
      })
      setFlagStatus('Flagged!'); setTimeout(() => setFlagStatus(''), 3000)
    } catch { setFlagStatus('Failed to flag') }
  }

  // ─── Complete Interview ───────────────────────────────
  const handleComplete = async () => {
    if (!interview) return
    setCompleting(true)
    let transcriptText = transcript.map(e =>
      e.speaker === 'interviewer' ? `Interviewer: ${e.text}` : `Candidate: ${e.text}`
    ).join('\n')
    if (!transcriptText.trim()) transcriptText = "No conversation transcript recorded."

    try {
      stopSTT()
      await apiClient.completeInterview(interview.id, { transcript: transcriptText })
      await leaveRoom()
      navigate(`/candidates/${candidateId}`)
    } catch (err) {
      console.error(err); alert('Failed to complete interview. Please try again.')
    }
    setCompleting(false)
  }

  // ─── Helpers ──────────────────────────────────────────
  const parseExistingTranscript = (raw: string): TranscriptEntry[] => {
    const lines = raw.split('\n'); let qNum = 0
    return lines.filter(l => l.trim()).map(l => {
      if (l.startsWith('Interviewer:')) {
        qNum++
        return { speaker: 'interviewer' as const, text: l.replace('Interviewer:', '').trim(), time: '', questionNum: qNum }
      }
      return { speaker: 'candidate' as const, text: l.replace('Candidate:', '').trim(), time: '' }
    })
  }

  const formatTimer = (s: number) => {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
  }

  const candidateName = candidate?.candidate?.name || 'Candidate'
  const interviewTitle = `${candidate?.role?.title || 'Software Engineer'} Interview`

  const copyInviteLink = async () => {
    if (!candidateId) return
    try {
      await apiClient.copyInvite(candidateId)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      alert('Could not copy the invitation. Check your sign-in and clipboard permissions.')
    }
  }

  // ─── Loading ──────────────────────────────────────────
  if (loading) {
    return (
      <div className="ir-loading">
        <div className="spinner" style={{ width: 48, height: 48 }} />
        <div className="ir-loading-text">Setting up interview workspace...</div>
      </div>
    )
  }

  // ═══════════════════════════════════════════════════════
  // INTERVIEW WORKSPACE LAYOUT
  // Header → Body (Resume | Meeting | Copilot) → Bottom (Transcript) → Controls
  // ═══════════════════════════════════════════════════════
  return (
    <div className="interview-workspace">

      {/* ── Header ── */}
      <div className="ws-header">
        <div className="ws-header-left">
          <div className="ws-header-dot" />
          <div className="ws-header-title">{interviewTitle}</div>
          <div className="ws-header-candidate">{candidateName}</div>
          <button
            onClick={copyInviteLink}
            style={{
              background: copied ? 'rgba(50,98,217,0.2)' : 'rgba(255,255,255,0.1)',
              border: `1px solid ${copied ? 'rgba(50,98,217,0.4)' : 'rgba(255,255,255,0.1)'}`,
              color: copied ? 'var(--accent-light)' : '#e2e8f0',
              padding: '4px 10px',
              borderRadius: '6px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              marginLeft: '12px',
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            {copied ? <><Check size={14} /> Copied</> : <><Link size={14} /> Share Invite</>}
          </button>
        </div>
        <div className="ws-header-right">
          <span className="ws-header-timer">{formatTimer(elapsed)}</span>
          {isScreenSharing && (
            <span className="ir-status-pill">
              <span className="ir-status-dot recording" style={{ background: '#10b981', boxShadow: '0 0 8px #10b981' }} /> SHARING
            </span>
          )}
          <span className="ir-status-pill">
            <span className={`ir-status-dot ${sttActive ? '' : 'inactive'}`} />
            {sttActive ? 'listening' : 'STT off'}
          </span>
        </div>
      </div>

      {/* ── Body: 3-column workspace ── */}
      {meetingState.isConnected && livekitUrl && livekitToken ? (
        <LiveKitRoom
          key="livekit-active"
          serverUrl={livekitUrl}
          token={livekitToken}
          connect={true}
          video={false}
          audio={false}
          style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden', width: '100%' }}
        >
          <MediaSync isScreenSharing={isScreenSharing} isCameraOn={meetingState.isCameraOn} isMuted={meetingState.isMuted} onScreenShareStop={() => setIsScreenSharing(false)} onCameraStop={toggleCamera} onMicStop={toggleMic} />
          <div className="ws-body" key="ws-body-active" style={{ width: '100%' }}>

        {/* Left: Resume Intel */}
        <ResumePanel 
          data={candidate} 
          collapsed={resumeCollapsed} 
          onToggleCollapse={() => setResumeCollapsed(!resumeCollapsed)} 
        />

        {/* Center: Meeting (~35%) */}
        <MeetingPanel />

        {/* Right: AI Copilot */}
        <CopilotPanel
          collapsed={copilotCollapsed}
          onToggleCollapse={() => setCopilotCollapsed(!copilotCollapsed)}
          sttActive={sttActive}
          currentSection={currentSection}
          onSectionChange={(s) => {
            const oldSec = currentSection
            setCurrentSection(s)
            setSuggestions([])
            if (interview?.id && s !== 'transcript') {
              apiClient.publishEvent(interview.id, 'section_transition', {
                from_section: oldSec,
                to_section: s
              }).catch(console.error)
            }
          }}
          suggestions={suggestions}
          loadingSuggestions={loadingSuggestions}
          onUseSuggestion={useSuggestion}
          onTriggerCopilot={() => triggerCopilot(transcript)}
          onToggleSpeaker={() => setCurrentSpeaker(s => s === 'interviewer' ? 'candidate' : 'interviewer')}
          transcript={transcript}
          interimText={interimText}
          currentSpeaker={currentSpeaker}
          candidateName={candidateName}
          transcriptEndRef={transcriptEndRef as any}
          activeTab={copilotTab}
          onTabChange={setCopilotTab}
        />
          </div>
        </LiveKitRoom>
      ) : (
        <div className="ws-body" key="ws-body-inactive">
          <ResumePanel data={candidate} collapsed={resumeCollapsed} onToggleCollapse={() => setResumeCollapsed(!resumeCollapsed)} />
          <MeetingPanel />
          <CopilotPanel
            collapsed={copilotCollapsed} onToggleCollapse={() => setCopilotCollapsed(!copilotCollapsed)}
            sttActive={sttActive} currentSection={currentSection} onSectionChange={setCurrentSection}
            suggestions={suggestions} loadingSuggestions={loadingSuggestions} onUseSuggestion={useSuggestion}
            onTriggerCopilot={() => triggerCopilot(transcript)} onToggleSpeaker={() => setCurrentSpeaker(s => s === 'interviewer' ? 'candidate' : 'interviewer')}
            transcript={transcript} interimText={interimText} currentSpeaker={currentSpeaker} candidateName={candidateName}
            transcriptEndRef={transcriptEndRef as any} activeTab={copilotTab} onTabChange={setCopilotTab}
          />
        </div>
      )}

      {/* ── Controls Bar ── */}
      <div className="ws-controls">
        <MeetingControls
          micOn={!meetingState.isMuted}
          cameraOn={meetingState.isCameraOn}
          isScreenSharing={isScreenSharing}
          sttActive={sttActive}
          currentSpeaker={currentSpeaker}
          completing={completing}
          onToggleMic={toggleMic}
          onToggleCamera={toggleCamera}
          onToggleScreenShare={() => setIsScreenSharing(!isScreenSharing)}
          onToggleSTT={toggleSTT}
          onToggleSpeaker={() => setCurrentSpeaker(s => s === 'interviewer' ? 'candidate' : 'interviewer')}
          onComplete={handleComplete}
          onTriggerCopilot={() => triggerCopilot(transcript)}
          manualQuestion={manualQuestion}
          onManualQuestionChange={setManualQuestion}
          onSendManualQuestion={handleSendManualQuestion}
          flagReason={flagReason}
          onFlagReasonChange={setFlagReason}
          onFlag={handleFlag}
          flagStatus={flagStatus}
        />
      </div>
    </div>
  )
}
