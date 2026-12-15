import { useEffect, useState } from 'react'
import { apiClient } from '../api/client'

interface TimelinePanelProps {
  interviewId: string
}

interface InterviewEvent {
  id: string
  interview_id: string
  event_type: string
  payload: any
  created_at: string
}

export default function TimelinePanel({ interviewId }: TimelinePanelProps) {
  const [events, setEvents] = useState<InterviewEvent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiClient.getEvents(interviewId)
      .then(evs => {
        setEvents(evs)
        setLoading(false)
      })
      .catch(err => {
        console.error('Failed to load events:', err)
        setLoading(false)
      })
  }, [interviewId])

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
        <div className="spinner" style={{ width: 30, height: 30 }} />
      </div>
    )
  }

  if (events.length === 0) {
    return (
      <div className="empty-state" style={{ padding: 24 }}>
        <div style={{ fontSize: 32 }}>⏳</div>
        <div className="empty-text">No interview events recorded</div>
        <div className="empty-hint">Event logs will appear once the interview room interaction starts.</div>
      </div>
    )
  }

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  }

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'transcript_segment':
        return '🎙'
      case 'interviewer_flag':
        return '⚠️'
      case 'section_transition':
        return '➔'
      case 'recording_status':
        return '🎥'
      case 'metadata_update':
        return '⚙'
      default:
        return '•'
    }
  }

  const getEventColor = (type: string) => {
    switch (type) {
      case 'interviewer_flag':
        return 'var(--danger)'
      case 'section_transition':
        return 'var(--accent-light)'
      case 'transcript_segment':
        return 'var(--accent-light)'
      default:
        return 'var(--text-muted)'
    }
  }

  return (
    <div className="card fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
      <div className="card-title" style={{ marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span>Interview Events Log &amp; Timeline</span>
        <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)' }}>{events.length} events logged</span>
      </div>

      <div className="timeline-container" style={{ display: 'flex', flexDirection: 'column', gap: 16, position: 'relative', paddingLeft: 16 }}>
        {/* Timeline connector line */}
        <div style={{
          position: 'absolute',
          left: 6,
          top: 8,
          bottom: 8,
          width: 2,
          background: 'var(--border)',
          zIndex: 0
        }} />

        {events.map((event) => {
          const icon = getEventIcon(event.event_type)
          const color = getEventColor(event.event_type)
          const typeLabel = event.event_type.replace(/_/g, ' ').toUpperCase()

          return (
            <div key={event.id} style={{ display: 'flex', gap: 12, position: 'relative', zIndex: 1 }}>
              {/* Icon / Bullet */}
              <div style={{
                width: 14,
                height: 14,
                borderRadius: '50%',
                background: 'var(--bg-card)',
                border: `2px solid ${color}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 9,
                color,
                fontWeight: 700,
                marginTop: 4,
                flexShrink: 0,
                boxShadow: '0 0 0 4px var(--bg-card)'
              }}>
                {/* Just display dot if no specific icon or keep small icon */}
              </div>

              {/* Event Details */}
              <div style={{ flex: 1, background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '10px 14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, fontWeight: 700, color, letterSpacing: '0.05em' }}>{typeLabel}</span>
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{formatTime(event.created_at)}</span>
                </div>

                {/* Event Payload rendering */}
                <div style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.5 }}>
                  {event.event_type === 'transcript_segment' && (
                    <div>
                      <strong style={{ color: event.payload.speaker === 'interviewer' ? 'var(--accent-light)' : 'var(--accent-light)' }}>
                        {event.payload.speaker === 'interviewer' ? 'Interviewer: ' : 'Candidate: '}
                      </strong>
                      "{event.payload.text}"
                    </div>
                  )}

                  {event.event_type === 'interviewer_flag' && (
                    <div style={{ color: 'var(--danger-light)' }}>
                      <strong>⚠️ Flagged: {event.payload.reason?.replace(/_/g, ' ')}</strong>
                      <div style={{ fontSize: 12, marginTop: 4, color: 'var(--text-secondary)' }}>
                        Question: {event.payload.question}
                      </div>
                      {event.payload.transcript_snapshot && (
                        <div style={{ fontSize: 12, marginTop: 4, fontStyle: 'italic', color: 'var(--text-muted)' }}>
                          "{event.payload.transcript_snapshot}"
                        </div>
                      )}
                    </div>
                  )}

                  {event.event_type === 'section_transition' && (
                    <div style={{ color: 'var(--text-secondary)' }}>
                      Transitioned copilot panel from <strong>{event.payload.from_section}</strong> to <strong>{event.payload.to_section}</strong>
                    </div>
                  )}

                  {/* Fallback */}
                  {event.event_type !== 'transcript_segment' && event.event_type !== 'interviewer_flag' && event.event_type !== 'section_transition' && (
                    <pre style={{ margin: 0, fontSize: 11, fontFamily: 'var(--font-mono)', overflowX: 'auto' }}>
                      {JSON.stringify(event.payload, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
