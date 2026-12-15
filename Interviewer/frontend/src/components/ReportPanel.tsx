import { useEffect, useState } from 'react'
import { apiClient } from '../api/client'

interface ReportPanelProps {
  candidateId: string
}

export default function ReportPanel({ candidateId }: ReportPanelProps) {
  const [report, setReport] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiClient.getCandidateReport(candidateId)
      .then(res => {
        setReport(res)
        setLoading(false)
      })
      .catch(err => {
        console.error('Failed to generate report:', err)
        setLoading(false)
      })
  }, [candidateId])

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
        <div className="spinner" style={{ width: 32, height: 32 }} />
      </div>
    )
  }

  if (!report) {
    return (
      <div className="empty-state">
        <div style={{ fontSize: 32 }}>❌</div>
        <div className="empty-text">Failed to generate report</div>
      </div>
    )
  }

  const handlePrint = () => {
    window.print()
  }

  const getRecColor = (rec: string) => {
    if (rec === 'HIRE') return 'var(--success)'
    if (rec === 'DISCUSS / MORE EVIDENCE') return 'var(--warning)'
    return 'var(--danger)'
  }

  return (
    <div className="report-card fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* CSS style block for printing */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .report-print-area, .report-print-area * {
            visibility: visible;
          }
          .report-print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            background: #fff !important;
            color: #000 !important;
            padding: 20px;
          }
          .no-print {
            display: none !important;
          }
          .card, .report-card, .report-print-area {
            box-shadow: none !important;
            border: none !important;
            background: #fff !important;
            color: #000 !important;
          }
          .badge {
            border: 1px solid #000 !important;
            color: #000 !important;
            background: transparent !important;
          }
          h1, h2, h3, h4, p, span, div, strong, li {
            color: #000 !important;
          }
        }
      `}</style>

      {/* Print Action Bar */}
      <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
        <button className="btn btn-primary" onClick={handlePrint}>
          🖨 Print / Export PDF
        </button>
      </div>

      {/* Report Content Wrapper */}
      <div className="report-print-area" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* Header Block */}
        <div style={{ borderBottom: '2px solid var(--border)', paddingBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h1 style={{ fontSize: 24, fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
                Candidate Evaluation Report
              </h1>
              <div style={{ color: 'var(--text-secondary)', marginTop: 4, fontSize: 14 }}>
                Platform assessment summary for candidate selection workflow.
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>REPORT ID</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--text-secondary)' }}>
                {report.candidate_id.substring(0, 8).toUpperCase()}-REP
              </div>
            </div>
          </div>
        </div>

        {/* Overview Row */}
        <div className="grid-2" style={{ gap: 24 }}>
          <div>
            <h2 style={{ fontSize: 13, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-muted)', marginBottom: 12 }}>
              Candidate &amp; Job Metadata
            </h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <tbody>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th scope="row" style={{ padding: '8px 0', color: 'var(--text-muted)', fontWeight: 'inherit', textAlign: 'left' }}>Name</th>
                  <td style={{ padding: '8px 0', fontWeight: 600, color: 'var(--text-primary)', textAlign: 'right' }}>
                    {report.candidate_name}
                  </td>
                </tr>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th scope="row" style={{ padding: '8px 0', color: 'var(--text-muted)', fontWeight: 'inherit', textAlign: 'left' }}>Email</th>
                  <td style={{ padding: '8px 0', color: 'var(--text-secondary)', textAlign: 'right' }}>
                    {report.candidate_email || 'N/A'}
                  </td>
                </tr>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th scope="row" style={{ padding: '8px 0', color: 'var(--text-muted)', fontWeight: 'inherit', textAlign: 'left' }}>Applied Role</th>
                  <td style={{ padding: '8px 0', fontWeight: 600, color: 'var(--text-primary)', textAlign: 'right' }}>
                    {report.role_title}
                  </td>
                </tr>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  <th scope="row" style={{ padding: '8px 0', color: 'var(--text-muted)', fontWeight: 'inherit', textAlign: 'left' }}>Company</th>
                  <td style={{ padding: '8px 0', color: 'var(--text-secondary)', textAlign: 'right' }}>
                    {report.company_name} ({report.project_name})
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, justifyContent: 'center', background: 'var(--bg-elevated)', padding: 20, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
                Fit Score
              </div>
              <div style={{ fontSize: 44, fontWeight: 900, color: getRecColor(report.recommendation), lineHeight: 1 }}>
                {report.fit_score.toFixed(1)}%
              </div>
            </div>
          </div>
        </div>

        {/* Fit Score Breakdown (Bars) */}
        {report.fit_score_breakdown && (
          <div>
            <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
              Evidence Breakdown Scores
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {Object.entries(report.fit_score_breakdown).map(([k, v]: any) => (
                <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 180, fontSize: 12, color: 'var(--text-secondary)', textTransform: 'capitalize' }}>
                    {k.replace(/_/g, ' ')}
                  </div>
                  <div style={{ flex: 1, height: 8, background: 'var(--border)', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{
                      width: `${v}%`,
                      height: '100%',
                      background: v >= 75 ? 'var(--success)' : v >= 55 ? 'var(--warning)' : 'var(--danger)',
                      borderRadius: 4
                    }} />
                  </div>
                  <div style={{ width: 40, fontSize: 12, fontWeight: 700, color: 'var(--text-primary)', textAlign: 'right' }}>
                    {v.toFixed(0)}%
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Interview Segment Ratings */}
        {Object.keys(report.segment_scores).length > 0 && (
          <div>
            <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
              Interview Segment Evaluations
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
              {Object.entries(report.segment_scores).map(([k, v]: any) => (
                <div key={k} style={{ padding: 12, background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'capitalize', marginBottom: 4 }}>
                    {k.replace(/_/g, ' ')}
                  </div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: v.score >= 75 ? 'var(--success)' : v.score >= 55 ? 'var(--warning)' : 'var(--danger)' }}>
                    {v.score.toFixed(0)}/100
                  </div>
                  <p style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4, height: 40, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical' }}>
                    {v.reasoning}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Flags Summary */}
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            Interviewer Flags &amp; Anomalies
          </h3>
          {report.flags.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {report.flags.map((flag: any, idx: number) => (
                <div key={idx} style={{ padding: 12, background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: 'var(--radius-sm)', color: 'var(--danger-light)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700 }}>
                    <span>⚠️ FLAG: {flag.reason?.replace(/_/g, ' ')}</span>
                    <span style={{ color: 'var(--text-muted)' }}>{flag.timestamp}</span>
                  </div>
                  <div style={{ fontSize: 12, marginTop: 4 }}>Question: {flag.question}</div>
                  <div style={{ fontSize: 11, fontStyle: 'italic', color: 'var(--text-secondary)', marginTop: 4 }}>
                    "{flag.transcript_snapshot}"
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--success)' }}>
              ✓ No critical flags or anomalies raised during the evaluation session.
            </div>
          )}
        </div>

        {/* Next Steps / Action Items */}
        <div>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 12, borderBottom: '1px solid var(--border)', paddingBottom: 6 }}>
            Recommended Next Steps
          </h3>
          <ul style={{ paddingLeft: 20, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {report.next_steps.map((step: string, idx: number) => (
              <li key={idx} style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {step}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
