/**
 * ResumePanel — Left sidebar showing candidate intelligence during the interview.
 * Displays fit score, claim graph highlights, and key skills for quick reference.
 */

import type { CandidateFullData } from '../types'
import { PanelLeftClose, PanelLeftOpen, ClipboardList, AlertTriangle, Star } from 'lucide-react'

interface ResumePanelProps {
  data: CandidateFullData | null
  collapsed: boolean
  onToggleCollapse: () => void
}

export default function ResumePanel({ data, collapsed, onToggleCollapse }: ResumePanelProps) {
  if (collapsed) {
    return (
      <div className="ws-panel ws-resume-panel collapsed" style={{ width: '48px', minWidth: '48px', padding: 0, flexShrink: 0 }}>
        <button 
          onClick={onToggleCollapse}
          style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', margin: '16px auto', display: 'block' }}
          title="Expand Intel"
        >
          <PanelLeftOpen size={20} />
        </button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="ws-panel ws-resume-panel">
        <div className="ws-panel-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="ws-panel-title">Candidate</span>
          <button onClick={onToggleCollapse} style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}><PanelLeftClose size={18} /></button>
        </div>
        <div className="ws-panel-body">
          <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
            <div className="spinner" style={{ width: 24, height: 24, margin: '0 auto 12px' }} />
            Loading...
          </div>
        </div>
      </div>
    )
  }

  const { candidate, role, fit_score, fit_score_breakdown: bd, claim_graph, verification_flags } = data

  // Get top claims (sorted by confidence)
  const topClaims = claim_graph
    ? Object.entries(claim_graph)
        .sort(([, a], [, b]) => b.confidence - a.confidence)
        .slice(0, 8)
    : []

  // Count evidence states
  const claimStats = claim_graph ? (() => {
    const entries = Object.values(claim_graph)
    return {
      total: entries.length,
      verified: entries.filter(c => c.evidence_sources.resume || c.evidence_sources.external_profile).length,
      unverified: entries.filter(c => !c.evidence_sources.resume && !c.evidence_sources.external_profile).length,
    }
  })() : null

  return (
    <div className="ws-panel ws-resume-panel">
      {/* Candidate Header */}
      <div className="ws-panel-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="ws-panel-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><ClipboardList size={16} /> Candidate Intel</span>
        <button 
          onClick={onToggleCollapse}
          style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
          title="Collapse Intel"
        >
          <PanelLeftClose size={18} />
        </button>
      </div>

      <div className="ws-panel-body">
        {/* Identity */}
        <div className="ws-section">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div className="ws-avatar">
              {candidate.name.charAt(0)}
            </div>
            <div>
              <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>{candidate.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{candidate.email || 'No email'}</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="badge badge-neutral" style={{ fontSize: 10 }}>{candidate.source || 'manual'}</span>
            {role && <span className={`badge badge-${role.category}`} style={{ fontSize: 10 }}>{role.title}</span>}
          </div>
        </div>

        {/* Fit Score */}
        {fit_score !== null && (
          <div className="ws-section">
            <div className="ws-section-label">Fit Score</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="ws-score-badge" style={{
                color: fit_score >= 75 ? 'var(--success)' : fit_score >= 55 ? 'var(--warning)' : 'var(--danger)',
                borderColor: fit_score >= 75 ? 'rgba(16,185,129,0.3)' : fit_score >= 55 ? 'rgba(245,158,11,0.3)' : 'rgba(239,68,68,0.3)',
              }}>
                {fit_score.toFixed(0)}
              </div>
              {bd && (
                <div style={{ flex: 1 }}>
                  {Object.entries(bd).slice(0, 4).map(([k, v]) => (
                    <div key={k} className="ws-mini-bar">
                      <span className="ws-mini-bar-label">{k.replace(/_/g, ' ')}</span>
                      <div className="ws-mini-bar-track">
                        <div className="ws-mini-bar-fill" style={{ width: `${v}%` }} />
                      </div>
                      <span className="ws-mini-bar-val">{v.toFixed(0)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Claim Stats */}
        {claimStats && (
          <div className="ws-section">
            <div className="ws-section-label">Claims</div>
            <div style={{ display: 'flex', gap: 8 }}>
              <div className="ws-stat-chip">
                <span className="ws-stat-num">{claimStats.total}</span>
                <span className="ws-stat-label">Total</span>
              </div>
              <div className="ws-stat-chip ws-stat-success">
                <span className="ws-stat-num">{claimStats.verified}</span>
                <span className="ws-stat-label">Verified</span>
              </div>
              <div className="ws-stat-chip ws-stat-warning">
                <span className="ws-stat-num">{claimStats.unverified}</span>
                <span className="ws-stat-label">Unverified</span>
              </div>
            </div>
          </div>
        )}

        {/* Verification Flags */}
        {verification_flags && verification_flags.length > 0 && (
          <div className="ws-section">
            <div className="ws-section-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AlertTriangle size={12} /> Flags ({verification_flags.length})</div>
            {(verification_flags as any[]).slice(0, 3).map((flag, i) => (
              <div key={i} className="ws-flag-item">
                {typeof flag === 'string' ? flag : (flag as any).reason || 'Unspecified'}
              </div>
            ))}
          </div>
        )}

        {/* Top Claims */}
        {topClaims.length > 0 && (
          <div className="ws-section">
            <div className="ws-section-label">Key Claims</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {topClaims.map(([id, claim]) => {
                const hasEvidence = claim.evidence_sources.resume || claim.evidence_sources.external_profile
                return (
                  <div key={id} className="ws-claim-item">
                    <span className={`ws-claim-dot ${hasEvidence ? 'verified' : 'pending'}`} />
                    <span className="ws-claim-text">{claim.text}</span>
                    <span className="ws-claim-conf">{(claim.confidence * 100).toFixed(0)}%</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Primary Segments for this role */}
        {role?.primary_segments && role.primary_segments.length > 0 && (
          <div className="ws-section">
            <div className="ws-section-label">Focus Areas</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {role.primary_segments.map(s => (
                <span key={s} className="badge badge-technical" style={{ display: 'flex', alignItems: 'center', gap: 4 }}><Star size={10} /> {s}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
