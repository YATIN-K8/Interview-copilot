import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { apiClient } from '../api/client'
import { ScoreRing, TimelinePanel, ReportPanel } from '../components'
import {
  FileText, UploadCloud, AlertTriangle, CheckCircle, Mic, Mail, FileCheck, BarChart2, MessageSquare, Clock, Video, Globe, ArrowLeft, Star, Link, Check
} from 'lucide-react'

export default function CandidateDetail() {
  const { candidateId } = useParams<{ candidateId: string }>()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'claims' | 'evaluation' | 'transcript' | 'recording' | 'timeline' | 'report'>('claims')
  const [uploading, setUploading] = useState(false)
  const [uploadStatus, setUploadStatus] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [copied, setCopied] = useState(false)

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

  const handleFileUpload = async (file: File) => {
    setUploading(true)
    setUploadStatus('Uploading & parsing resume...')
    try {
      await apiClient.uploadResume(candidateId!, file)
      setUploadStatus('✓ Parsed successfully! Scoring candidate fit...')
      // Auto score after upload
      await apiClient.scoreCandidate(candidateId!)
      // Refresh page data
      const updated = await apiClient.getCandidateFull(candidateId!)
      setData(updated)
      setUploadStatus('✓ Uploaded, parsed and scored successfully!')
    } catch (err) {
      console.error(err)
      setUploadStatus('Upload failed. Please check the file type and try again.')
    } finally {
      setUploading(false)
    }
  }

  const parseTranscript = (raw: string) => {
    if (!raw) return []
    const lines = raw.split('\n')
    const result: { sender: 'interviewer' | 'candidate'; text: string }[] = []
    lines.forEach(l => {
      if (l.startsWith('Interviewer:')) {
        result.push({ sender: 'interviewer', text: l.replace('Interviewer:', '').trim() })
      } else if (l.startsWith('Candidate:')) {
        result.push({ sender: 'candidate', text: l.replace('Candidate:', '').trim() })
      }
    })
    return result
  }

  useEffect(() => {
    apiClient.getCandidateFull(candidateId!).then(d => { 
      setData(d)
      setLoading(false)
      if (d.interviews?.length > 0 && d.interviews[0].status === 'completed') {
        setActiveTab('report')
      }
    }).catch(() => setLoading(false))
  }, [candidateId])

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
      <div className="spinner" style={{ width: 40, height: 40 }} />
    </div>
  )
  if (!data) return (
    <div className="empty-state"><div className="empty-icon"><AlertTriangle size={32} /></div><div className="empty-text">Candidate not found</div></div>
  )

  const bd = data.fit_score_breakdown as Record<string, number> | null
  const claimGraph = data.claim_graph as Record<string, { text: string; category: string; evidence_sources: { resume: boolean | null; external_profile: boolean | null; interview: boolean | null }; confidence: number }> | null
  const SEGMENT_LABELS = [
    'Technical / Domain Knowledge', 'Project Depth & Ownership',
    'Problem Solving', 'Claim Validation', 'Communication'
  ]

  return (
    <div>
      <button className="btn btn-ghost btn-sm" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => navigate(-1)}><ArrowLeft size={14} /> Back</button>

      {/* Header */}
      <div className="card fade-in" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
          <div style={{
            width: 64, height: 64, borderRadius: '50%',
            background: 'linear-gradient(135deg, var(--accent), #059669)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 24, fontWeight: 700, flexShrink: 0
          }}>
            {data.candidate.name.charAt(0)}
          </div>
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: 22, fontWeight: 800, color: 'var(--text-primary)' }}>{data.candidate.name}</h1>
            <div style={{ color: 'var(--text-secondary)', fontSize: 14, marginTop: 2 }}>{data.candidate.email || 'No email'}</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
              <span className="badge badge-neutral">{data.candidate.source || 'manual'}</span>
              {data.role && (
                <>
                  <span className="badge badge-neutral" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><FileText size={12} /> {data.role.title}</span>
                  <span className={`badge badge-${data.role.category}`}>{data.role.category}</span>
                </>
              )}
              {!data.candidate.resume_gcs_path ? (
                <>
                  <button
                    onClick={() => fileRef.current?.click()}
                    className="badge badge-warning"
                    style={{ border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    <FileText size={14} /> Upload Resume
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".pdf,.docx,.doc"
                    style={{ display: 'none' }}
                    onChange={e => { const f = e.target.files?.[0]; if (f) void handleFileUpload(f) }}
                  />
                </>
              ) : (
                <a
                  href={`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/v1/resume/candidates/${candidateId}/resume`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="badge badge-neutral"
                  style={{ textDecoration: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <FileText size={14} /> View Resume
                </a>
              )}
              {data.verification_flags?.length > 0
                ? <span className="badge badge-warning" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><AlertTriangle size={12} /> {data.verification_flags.length} flag(s)</span>
                : <span className="badge badge-success" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><CheckCircle size={12} /> No flags</span>}
            </div>
          </div>
          {data.fit_score !== null && (
            <div style={{ textAlign: 'center' }}>
              <div style={{
                fontSize: 48, fontWeight: 900, lineHeight: 1,
                color: data.fit_score >= 75 ? 'var(--success)' : data.fit_score >= 55 ? 'var(--warning)' : 'var(--danger)'
              }}>
                {data.fit_score.toFixed(1)}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>Fit Score</div>
            </div>
          )}
        </div>
      </div>

      <div className="grid-2" style={{ gap: 20, marginBottom: 20 }}>
        {/* Fit Score Breakdown */}
        {bd && (
          <div className="card fade-in">
            <div className="card-title" style={{ marginBottom: 20 }}>Fit Score Breakdown</div>
            {Object.entries(bd).map(([k, v]) => (
              <div key={k} className="score-bar-row">
                <div className="score-bar-label" style={{ width: 160, fontSize: 12 }}>{k.replace(/_/g, ' ')}</div>
                <div className="score-bar-track">
                  <div className="score-bar-fill" style={{
                    width: `${v}%`,
                    background: v >= 75 ? 'var(--success)' : v >= 55 ? 'var(--warning)' : 'var(--danger)'
                  }} />
                </div>
                <div className="score-bar-value">{v.toFixed(0)}</div>
              </div>
            ))}
          </div>
        )}

        {/* Interview Segment Scores */}
        <div className="card fade-in">
          <div className="card-title" style={{ marginBottom: 20 }}>Interview Segments</div>
          {data.role?.primary_segments?.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <div className="section-title">Primary for this role</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {data.role.primary_segments.map((s: string) => (
                  <span key={s} className="badge badge-technical" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Star size={10} /> {s}</span>
                ))}
              </div>
            </div>
          )}
          {data.interviews?.length > 0 && data.interviews[0].segment_scores ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, justifyContent: 'center' }}>
              {SEGMENT_LABELS.map((label, i) => {
                const seg = data.interviews[0].segment_scores
                const key = label.toLowerCase().replace(/ /g, '_').replace(/[/&]/g, '')
                const segDetail = seg[key] || seg[Object.keys(seg)[i]]
                const score = typeof segDetail === 'object' && segDetail !== null ? (segDetail.score ?? 0) : (segDetail ?? 0)
                return <ScoreRing key={label} score={score} label={label} />
              })}
            </div>
          ) : (
            <div className="empty-state" style={{ padding: 24 }}>
              <div style={{ color: 'var(--text-muted)' }}><Mic size={32} /></div>
              <div className="empty-text">
                {data.interviews?.length > 0 ? 'Interview In Progress' : 'No interview yet'}
              </div>
              <div className="empty-hint" style={{ marginBottom: 12 }}>
                {data.interviews?.length > 0 ? 'The interview has been started.' : 'Segment scores appear after interview'}
              </div>
              <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={copyInviteLink}
                >
                  {copied ? <Check size={14} /> : <Link size={14} />} {copied ? 'Copied' : 'Share Invite'}
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => navigate(`/interview/${candidateId}`)}
                >
                  <Mic size={14} /> {data.interviews?.length > 0 ? 'Resume Interview' : 'Start Live Interview'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabs Selector */}
      {((claimGraph && Object.keys(claimGraph).length > 0) || (data.interviews?.length > 0 && data.interviews[0].status === 'completed')) && (
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 20, gap: 16 }}>
        <button
          className={`btn btn-ghost`}
          style={{
            borderBottom: activeTab === 'claims' ? '2px solid var(--accent)' : '2px solid transparent',
            borderRadius: 0,
            padding: '12px 12px',
            color: activeTab === 'claims' ? 'var(--accent-light)' : 'var(--text-secondary)',
            display: 'flex', alignItems: 'center', gap: 8
          }}
          onClick={() => setActiveTab('claims')}
        >
          <BarChart2 size={16} /> Claim-to-Evidence Graph
        </button>
        {data.interviews?.length > 0 && data.interviews[0].status === 'completed' && (
          <>
            <button
              className={`btn btn-ghost`}
              style={{
                borderBottom: activeTab === 'report' ? '2px solid var(--accent)' : '2px solid transparent',
                borderRadius: 0,
                padding: '12px 12px',
                color: activeTab === 'report' ? 'var(--accent-light)' : 'var(--text-secondary)',
                display: 'flex', alignItems: 'center', gap: 8
              }}
              onClick={() => setActiveTab('report')}
            >
              <FileCheck size={16} /> Evaluation Scorecard
            </button>
            <button
              className={`btn btn-ghost`}
              style={{
                borderBottom: activeTab === 'evaluation' ? '2px solid var(--accent)' : '2px solid transparent',
                borderRadius: 0,
                padding: '12px 12px',
                color: activeTab === 'evaluation' ? 'var(--accent-light)' : 'var(--text-secondary)',
                display: 'flex', alignItems: 'center', gap: 8
              }}
              onClick={() => setActiveTab('evaluation')}
            >
              <MessageSquare size={16} /> AI Evaluation Details
            </button>
            <button
              className={`btn btn-ghost`}
              style={{
                borderBottom: activeTab === 'transcript' ? '2px solid var(--accent)' : '2px solid transparent',
                borderRadius: 0,
                padding: '12px 12px',
                color: activeTab === 'transcript' ? 'var(--accent-light)' : 'var(--text-secondary)',
                display: 'flex', alignItems: 'center', gap: 8
              }}
              onClick={() => setActiveTab('transcript')}
            >
              <Mic size={16} /> Interview Transcript
            </button>
            <button
              className={`btn btn-ghost`}
              style={{
                borderBottom: activeTab === 'timeline' ? '2px solid var(--accent)' : '2px solid transparent',
                borderRadius: 0,
                padding: '12px 12px',
                color: activeTab === 'timeline' ? 'var(--accent-light)' : 'var(--text-secondary)',
                display: 'flex', alignItems: 'center', gap: 8
              }}
              onClick={() => setActiveTab('timeline')}
            >
              <Clock size={16} /> Event Timeline
            </button>
            {data.interviews[0].has_recording && (
              <button
                className={`btn btn-ghost`}
                style={{
                  borderBottom: activeTab === 'recording' ? '2px solid var(--accent)' : '2px solid transparent',
                  borderRadius: 0,
                  padding: '12px 12px',
                  color: activeTab === 'recording' ? 'var(--accent-light)' : 'var(--text-secondary)',
                  display: 'flex', alignItems: 'center', gap: 8
                }}
                onClick={() => setActiveTab('recording')}
              >
                <Video size={16} /> Session Recording
              </button>
            )}
          </>
        )}
      </div>
      )}

      {/* Tab Panels */}
      <div style={{ marginBottom: 40 }}>
        {activeTab === 'report' && (
          <ReportPanel candidateId={candidateId!} />
        )}

        {activeTab === 'timeline' && data.interviews?.[0] && (
          <TimelinePanel interviewId={data.interviews[0].id} />
        )}

        {activeTab === 'claims' && (!claimGraph || Object.keys(claimGraph).length === 0) && (
          <div className="card fade-in" style={{ textAlign: 'center', padding: '60px 40px' }}>
            <div style={{ color: 'var(--text-muted)', marginBottom: 20 }}><FileText size={48} /></div>
            <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8, color: 'var(--text-primary)' }}>
              No Resume Uploaded Yet
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 32, maxWidth: 500, margin: '0 auto 32px', lineHeight: 1.6 }}>
              Upload this candidate's resume (PDF or DOCX) to parse skills and claims, build the evidence graph, and automatically compute a Fit Score.
            </p>
            {uploadStatus && (
              <div className={`alert ${uploadStatus.startsWith('✓') ? 'alert-success' : 'alert-warning'}`} style={{ marginBottom: 24, maxWidth: 500, margin: '0 auto 24px' }}>
                {uploadStatus}
              </div>
            )}
            <div role="button" tabIndex={0}
                aria-label="Upload resume"
                onKeyDown={(event) => {
                  if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault()
                    event.currentTarget.click()
                  }
                }}
              className={`upload-zone ${dragOver ? 'drag-over' : ''}`}
              style={{ maxWidth: 500, margin: '0 auto', padding: '40px 20px', border: '2px dashed var(--border)', borderRadius: 'var(--radius)', cursor: 'pointer', background: 'var(--bg-elevated)' }}
              onClick={() => fileRef.current?.click()}
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => {
                e.preventDefault(); setDragOver(false)
                const file = e.dataTransfer.files[0]
                if (file) void handleFileUpload(file)
              }}
            >
              {uploading ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
                  <div className="spinner" style={{ width: 40, height: 40 }} />
                  <div style={{ fontSize: 14, color: 'var(--text-secondary)', fontWeight: 500 }}>Processing resume...</div>
                </div>
              ) : (
                <>
                  <div style={{ color: 'var(--text-muted)', marginBottom: 12 }}><UploadCloud size={32} /></div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 4 }}>
                    Drop resume here or click to browse
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>PDF or DOCX · Max 10MB</div>
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'claims' && claimGraph && Object.keys(claimGraph).length > 0 && (
          <div className="card fade-in">
            <div className="card-title" style={{ marginBottom: 20 }}>Claim-to-Evidence Graph</div>
            <div style={{ display: 'grid', gap: 8 }}>
              {Object.entries(claimGraph).map(([id, claim]) => {
                const resumeOk = claim.evidence_sources.resume
                const extOk = claim.evidence_sources.external_profile
                const intOk = claim.evidence_sources.interview
                const anyEvidence = resumeOk || extOk || intOk
                return (
                  <div key={id} style={{
                    padding: '12px 16px',
                    background: 'var(--bg-elevated)',
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${anyEvidence ? 'rgba(16,185,129,0.2)' : 'rgba(245,158,11,0.2)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                  }}>
                    <span className={`badge ${anyEvidence ? 'badge-success' : 'badge-warning'}`} style={{ flexShrink: 0 }}>
                      {claim.category}
                    </span>
                    <span style={{ fontSize: 13, color: 'var(--text-secondary)', flex: 1 }}>{claim.text}</span>
                    <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                      <span title="Resume evidence" style={{ fontSize: 11, padding: '4px 8px', borderRadius: 4, display: 'flex', alignItems: 'center', gap: 4,
                        background: resumeOk ? 'var(--success-bg)' : 'var(--bg-card)', color: resumeOk ? 'var(--success)' : 'var(--text-muted)' }}>
                        <FileText size={10} /> Resume
                      </span>
                      <span title="External profile" style={{ fontSize: 11, padding: '4px 8px', borderRadius: 4, display: 'flex', alignItems: 'center', gap: 4,
                        background: extOk === true ? 'var(--success-bg)' : extOk === false ? 'var(--danger-bg)' : 'var(--bg-card)',
                        color: extOk === true ? 'var(--success)' : extOk === false ? 'var(--danger)' : 'var(--text-muted)' }}>
                        <Globe size={10} /> External
                      </span>
                      <span title="Interview evidence" style={{ fontSize: 11, padding: '4px 8px', borderRadius: 4, display: 'flex', alignItems: 'center', gap: 4,
                        background: intOk === true ? 'var(--success-bg)' : intOk === false ? 'var(--danger-bg)' : 'var(--bg-card)',
                        color: intOk === true ? 'var(--success)' : intOk === false ? 'var(--danger)' : 'var(--text-muted)' }}>
                        <Mic size={10} /> Interview
                      </span>
                    </div>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', flexShrink: 0 }}>
                      {(claim.confidence * 100).toFixed(0)}% conf
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {activeTab === 'evaluation' && data.interviews?.[0] && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Detailed Segment Evaluation */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {[
                { key: 'technical_domain_knowledge', label: 'Technical / Domain Knowledge' },
                { key: 'project_depth_ownership', label: 'Project Depth & Ownership' },
                { key: 'problem_solving', label: 'Problem Solving' },
                { key: 'claim_validation', label: 'Claim Validation' },
                { key: 'communication', label: 'Communication' }
              ].map(seg => {
                const segData = data.interviews[0].segment_scores?.[seg.key]
                if (!segData) return null
                const scoreVal = typeof segData === 'object' && segData !== null ? (segData.score ?? 0) : (segData ?? 0)
                const reasoning = typeof segData === 'object' && segData !== null ? segData.reasoning : ''
                const evidence = typeof segData === 'object' && segData !== null ? (segData.evidence ?? []) : []
                const color = scoreVal >= 75 ? 'var(--success)' : scoreVal >= 55 ? 'var(--warning)' : 'var(--danger)'
                return (
                  <div key={seg.key} className="card fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                      <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-primary)' }}>{seg.label}</h3>
                      <span className="badge" style={{ background: `${color}22`, color, fontSize: 14, fontWeight: 700, padding: '4px 12px' }}>
                        Score: {scoreVal.toFixed(0)}
                      </span>
                    </div>
                    <div style={{ marginBottom: 14 }}>
                      <div className="section-title" style={{ fontSize: 11, marginBottom: 6 }}>AI Reasoning</div>
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>{reasoning || 'No details provided.'}</p>
                    </div>
                    {evidence.length > 0 && (
                      <div>
                        <div className="section-title" style={{ fontSize: 11, marginBottom: 6 }}>Transcript Evidence</div>
                        <ul style={{ paddingLeft: 20, margin: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {evidence.map((ev: string, idx: number) => (
                            <li key={idx} style={{ fontSize: 13, color: 'var(--text-secondary)', fontStyle: 'italic', lineHeight: 1.5 }}>
                              "{ev}"
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Summarized Flags */}
            {data.interviews[0].interviewer_flags?.length > 0 && (
              <div className="card fade-in">
                <div className="card-title" style={{ marginBottom: 16 }}>Interviewer Flags Summary</div>
                {data.interviews[0].interviewer_flags.map((flag: any, i: number) => (
                  <div key={i} className="alert alert-warning" style={{ marginBottom: 8 }}>
                    <div>
                      <strong>{flag.reason.replace(/_/g, ' ')}</strong>
                      <div style={{ fontSize: 12, marginTop: 4 }}>Flagged Question: {flag.question}</div>
                      {flag.transcript_snapshot && (
                        <div style={{ marginTop: 6, fontFamily: 'var(--font-mono)', fontSize: 12,
                          padding: 8, background: 'rgba(0,0,0,0.2)', borderRadius: 4 }}>
                          "{flag.transcript_snapshot}"
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'transcript' && data.interviews?.[0] && (
          <div className="card fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <div className="card-title" style={{ marginBottom: 20 }}>Complete Interview Transcript</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {(() => {
                const parsedMsgs = parseTranscript(data.interviews[0].transcript)
                if (parsedMsgs.length === 0) {
                  return <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>No transcript content found.</div>
                }
                return parsedMsgs.map((m, idx) => {
                  // Check if flagged
                  const matchedFlag = data.interviews[0].interviewer_flags?.find((f: any) => 
                    m.sender === 'candidate' && (
                      m.text.toLowerCase().includes(f.transcript_snapshot.toLowerCase()) || 
                      f.transcript_snapshot.toLowerCase().includes(m.text.toLowerCase())
                    )
                  )
                  const isInt = m.sender === 'interviewer'
                  return (
                    <div 
                      key={idx} 
                      style={{
                        alignSelf: isInt ? 'flex-start' : 'flex-end',
                        maxWidth: '80%',
                        padding: '12px 16px',
                        borderRadius: 12,
                        background: isInt ? 'var(--bg-elevated)' : 'rgba(16, 185, 129, 0.08)',
                        border: isInt ? '1px solid var(--border)' : '1px solid rgba(16, 185, 129, 0.2)',
                      }}
                    >
                      <div style={{ fontSize: 11, fontWeight: 700, color: isInt ? 'var(--accent-light)' : 'var(--accent-light)', marginBottom: 4 }}>
                        {isInt ? 'Interviewer' : data.candidate.name}
                      </div>
                      <div style={{ fontSize: 13, color: 'var(--text-primary)', lineHeight: 1.5 }}>{m.text}</div>
                      {matchedFlag && (
                        <div className="alert alert-warning" style={{ marginTop: 8, padding: '6px 12px', fontSize: 11, marginBottom: 0 }}>
                          ⚠️ <strong>Interviewer Flag:</strong> {matchedFlag.reason.replace(/_/g, ' ')}
                        </div>
                      )}
                    </div>
                  )
                })
              })()}
            </div>
          </div>
        )}

        {activeTab === 'recording' && data.interviews?.[0] && (
          <div className="card fade-in" style={{ background: 'var(--bg-card)', border: '1px solid var(--border)' }}>
            <div className="card-title" style={{ marginBottom: 20 }}>Interview Session Recording</div>
            <div style={{ display: 'flex', justifyContent: 'center', background: '#000', borderRadius: 8, overflow: 'hidden', border: '1px solid var(--border)' }}>
              <video
                controls
                src={`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/v1/interview/${data.interviews[0].id}/recording`}
                style={{ maxWidth: '100%', maxHeight: 500 }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
