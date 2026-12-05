/**
 * CandidateRow — Table row for displaying a candidate in the role detail view.
 * Shows name, source, fit score, breakdown bars, flags, and action buttons.
 */

import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiClient, type Candidate } from '../api/client'
import { AlertTriangle, CheckCircle, ArrowRight } from 'lucide-react'

interface CandidateRowProps {
  candidate: Candidate
  onScore: (id: string) => void
  onRefresh: () => void
}

export default function CandidateRow({ candidate: c, onScore, onRefresh }: CandidateRowProps) {
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const bd = c.fit_score_breakdown as Record<string, number> | null

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      await apiClient.uploadResume(c.id, file)
      // Auto score after successful upload
      await apiClient.scoreCandidate(c.id)
      onRefresh()
    } catch (err) {
      console.error(err)
      alert("Failed to upload or parse resume. Please ensure the file is a valid PDF/DOCX and try again.")
    } finally {
      setUploading(false)
    }
  }

  return (
    <tr>
      <td onClick={() => navigate(`/candidates/${c.id}`)} style={{ cursor: 'pointer' }}>
        <div style={{ fontWeight: 600, color: 'var(--accent-light)', textDecoration: 'underline' }}>{c.name}</div>
        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.email || '—'}</div>
      </td>
      <td><span className="badge badge-neutral">{c.source || 'manual'}</span></td>
      <td>
        {c.fit_score !== null && c.fit_score !== undefined ? (
          <span style={{
            fontWeight: 800, fontSize: 18,
            color: c.fit_score >= 75 ? 'var(--success)' : c.fit_score >= 55 ? 'var(--warning)' : 'var(--danger)'
          }}>
            {c.fit_score.toFixed(1)}
          </span>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>—</span>
        )}
      </td>
      <td>
        {bd ? (
          <div style={{ minWidth: 200 }}>
            {Object.entries(bd).map(([k, v]) => (
              <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', width: 120 }}>
                  {k.replace(/_/g, ' ')}
                </div>
                <div style={{ flex: 1, height: 4, background: 'var(--bg-elevated)', borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ width: `${v}%`, height: '100%', background: 'var(--accent)', borderRadius: 2 }} />
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', width: 28 }}>{v.toFixed(0)}</div>
              </div>
            ))}
          </div>
        ) : (
          <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
            {c.resume_uploaded ? 'Pending Fit Score' : 'No Resume Uploaded'}
          </span>
        )}
      </td>
      <td>
        {c.verification_flags?.length > 0
          ? <span className="badge badge-warning" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><AlertTriangle size={12} /> {c.verification_flags.length} flag(s)</span>
          : <span className="badge badge-success" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><CheckCircle size={12} /> Clean</span>}
      </td>
      <td>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          {uploading ? (
            <div className="spinner" style={{ width: 16, height: 16 }} />
          ) : !c.resume_uploaded ? (
            <>
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Upload Resume
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.doc"
                style={{ display: 'none' }}
                onChange={handleFileChange}
              />
            </>
          ) : (
            !c.fit_score && (
              <button id={`score-${c.id}`} className="btn btn-secondary btn-sm" onClick={() => onScore(c.id)}>
                Score
              </button>
            )
          )}
          <button id={`detail-${c.id}`} className="btn btn-ghost btn-sm" style={{ display: 'flex', alignItems: 'center', gap: 4 }}
            onClick={() => navigate(`/candidates/${c.id}`)}>View <ArrowRight size={14} /></button>
        </div>
      </td>
    </tr>
  )
}
