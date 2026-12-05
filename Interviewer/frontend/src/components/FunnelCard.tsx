/**
 * FunnelCard — Project summary card with hiring funnel and top candidates.
 * Used in Dashboard to display per-project overview.
 */

import { useNavigate } from 'react-router-dom'
import type { ProjectSummary } from '../api/client'

interface FunnelCardProps {
  summary: ProjectSummary
}

export default function FunnelCard({ summary }: FunnelCardProps) {
  const navigate = useNavigate()
  return (
    <div className="card fade-in" style={{ marginBottom: 24 }}>
      <div className="card-header">
        <div>
          <div className="card-title">{summary.project_name}</div>
          <div className="card-subtitle">{summary.company}</div>
        </div>
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {summary.roles.length} role{summary.roles.length !== 1 ? 's' : ''}
        </span>
      </div>

      {summary.roles.map(role => (
        <div
          key={role.role_id}
          style={{
            marginBottom: 24, padding: 20, background: 'var(--bg-elevated)',
            borderRadius: 'var(--radius-md)', border: '1px solid var(--border)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}>
              {role.role_title}
            </span>
            <span className={`badge badge-${role.role_category}`}>{role.role_category}</span>
            {role.primary_segments.map(s => (
              <span key={s} className="badge badge-neutral" style={{ fontSize: 11 }}>★ {s}</span>
            ))}
          </div>

          {/* Funnel */}
          <div className="funnel-row">
            {[
              { label: 'Sourced', val: role.funnel.sourced },
              { label: 'Parsed', val: role.funnel.resume_parsed },
              { label: 'Shortlisted', val: role.funnel.shortlisted },
              { label: 'Interviewed', val: role.funnel.interviewed },
            ].map((step, i) => (
              <div key={i} className="funnel-step">
                <div className="step-count">{step.val}</div>
                <div className="step-label">{step.label}</div>
              </div>
            ))}
          </div>

          {/* Top candidates */}
          {role.top_candidates.length > 0 ? (
            <div>
              <div className="section-title">Top Candidates</div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Source</th>
                    <th>Fit Score</th>
                    <th>Flags</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {role.top_candidates.map(c => (
                    <tr key={c.id}>
                      <td
                        onClick={() => navigate(`/candidates/${c.id}`)}
                        style={{ color: 'var(--accent-light)', fontWeight: 500, cursor: 'pointer', textDecoration: 'underline' }}
                      >
                        {c.name}
                      </td>
                      <td>
                        <span className="badge badge-neutral">{c.source || 'manual'}</span>
                      </td>
                      <td>
                        {c.fit_score !== null ? (
                          <span style={{
                            fontWeight: 700,
                            color: c.fit_score >= 75 ? 'var(--success)' :
                              c.fit_score >= 55 ? 'var(--warning)' : 'var(--danger)'
                          }}>
                            {c.fit_score.toFixed(1)}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td>
                        {c.has_flags
                          ? <span className="badge badge-warning">⚠ Flags</span>
                          : <span className="badge badge-success">✓ Clean</span>}
                      </td>
                      <td>
                        <button
                          id={`view-candidate-${c.id}`}
                          className="btn btn-ghost btn-sm"
                          onClick={() => navigate(`/candidates/${c.id}`)}
                        >
                          View →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div style={{ marginTop: 12 }}>
                <button
                  id={`view-all-${role.role_id}`}
                  className="btn btn-secondary btn-sm"
                  onClick={() => navigate(`/projects/${summary.project_id}/roles/${role.role_id}`)}
                >
                  View All Candidates
                </button>
              </div>
            </div>
          ) : (
            <div className="empty-state" style={{ padding: '24px 0' }}>
              <div className="empty-text">No candidates yet</div>
              <div className="empty-hint">Upload resumes from the role page</div>
              <button
                id={`go-role-${role.role_id}`}
                className="btn btn-secondary btn-sm"
                style={{ marginTop: 12 }}
                onClick={() => navigate(`/projects/${summary.project_id}/roles/${role.role_id}`)}
              >
                Go to Role Page →
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
