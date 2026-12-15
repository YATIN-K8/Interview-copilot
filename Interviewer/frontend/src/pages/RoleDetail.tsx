import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { apiClient, type Candidate } from '../api/client'
import { CandidateRow } from '../components'
import { ArrowLeft, UploadCloud, User, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react'

export default function RoleDetail() {
  const { roleId } = useParams<{ projectId: string; roleId: string }>()
  const navigate = useNavigate()
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [loading, setLoading] = useState(true)
  const [scoring, setScoring] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [addForm, setAddForm] = useState({ name: '', email: '', source: 'manual' })
  const [showAdd, setShowAdd] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [pendingCandidate, setPendingCandidate] = useState<string | null>(null)
  const [uploadStatus, setUploadStatus] = useState('')

  const [sortBy, setSortBy] = useState<'name' | 'fit_score' | 'flags'>('fit_score')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  const handleSort = (field: 'name' | 'fit_score' | 'flags') => {
    if (sortBy === field) {
      setSortOrder(o => o === 'asc' ? 'desc' : 'asc')
    } else {
      setSortBy(field)
      setSortOrder('desc')
    }
  }

  const sortedCandidates = [...candidates].sort((a, b) => {
    if (sortBy === 'name') {
      const aVal = a.name.toLowerCase()
      const bVal = b.name.toLowerCase()
      return sortOrder === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal)
    } else if (sortBy === 'fit_score') {
      const aVal = a.fit_score ?? -1
      const bVal = b.fit_score ?? -1
      return sortOrder === 'asc' ? aVal - bVal : bVal - aVal
    } else if (sortBy === 'flags') {
      const aVal = a.verification_flags?.length ?? 0
      const bVal = b.verification_flags?.length ?? 0
      return sortOrder === 'asc' ? aVal - bVal : bVal - aVal
    }
    return 0
  })

  const load = async () => {
    if (!roleId) return
    try { setCandidates(await apiClient.getCandidates(roleId)) } catch (_) {}
    setLoading(false)
  }

  useEffect(() => { void load() }, [roleId])

  async function handleAddCandidate(e: React.FormEvent) {
    e.preventDefault()
    const c = await apiClient.addCandidate({ role_id: roleId!, ...addForm })
    setPendingCandidate(c.id)
    setShowAdd(false)
    setAddForm({ name: '', email: '', source: 'manual' })
    setUploadStatus('Candidate added. Now upload their resume below.')
    await load()
  }

  async function handleFileUpload(file: File, candidateId?: string) {
    const cid = candidateId || pendingCandidate
    if (!cid) { setUploadStatus('Select or create a candidate first.'); return }
    setUploadStatus('Uploading & parsing resume...')
    try {
      const result = await apiClient.uploadResume(cid, file)
      setUploadStatus(`✓ Parsed: ${result.total_claims} claims found (${result.claims_with_evidence} with evidence). Click "Score" to compute Fit Score.`)
      await load()
    } catch { setUploadStatus('Upload failed.') }
  }

  async function handleScore(candidateId: string) {
    setScoring(candidateId)
    try { await apiClient.scoreCandidate(candidateId); await load() } catch (_) {}
    setScoring(null)
  }

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <button className="btn btn-ghost btn-sm" style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => navigate('/')}><ArrowLeft size={14} /> Dashboard</button>
          <h1 className="page-title">Role Candidates</h1>
          <p className="page-subtitle">Upload resumes and compute evidence-based Fit Scores</p>
        </div>
        <button id="add-candidate-btn" className="btn btn-primary" onClick={() => setShowAdd(s => !s)}>
          + Add Candidate
        </button>
      </div>

      {showAdd && (
        <div className="card fade-in" style={{ marginBottom: 20 }}>
          <div className="card-title" style={{ marginBottom: 16 }}>Register Candidate</div>
          <form onSubmit={handleAddCandidate}>
            <div className="grid-3">
              <div className="form-group">
                <label htmlFor="cand-name" className="form-label">Name</label>
                <input id="cand-name" className="form-input" required placeholder="Full Name"
                  value={addForm.name} onChange={e => setAddForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div className="form-group">
                <label htmlFor="cand-email" className="form-label">Email (optional)</label>
                <input id="cand-email" className="form-input" placeholder="email@example.com"
                  value={addForm.email} onChange={e => setAddForm(f => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="form-group">
                <label htmlFor="cand-source" className="form-label">Source</label>
                <select id="cand-source" className="form-select"
                  value={addForm.source} onChange={e => setAddForm(f => ({ ...f, source: e.target.value }))}>
                  <option value="manual">Manual Upload</option>
                </select>
              </div>
            </div>
            <button id="save-candidate-btn" type="submit" className="btn btn-primary btn-sm">Save Candidate</button>
          </form>
        </div>
      )}

      {/* Upload zone */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title" style={{ marginBottom: 12 }}>Upload Resume</div>
        {uploadStatus && (
          <div className={`alert ${uploadStatus.startsWith('✓') ? 'alert-success' : 'alert-warning'}`} style={{ marginBottom: 12 }}>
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
          id="upload-zone"
          className={`upload-zone ${dragOver ? 'drag-over' : ''}`}
          onClick={() => fileRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={e => {
            e.preventDefault(); setDragOver(false)
            const file = e.dataTransfer.files[0]
            if (file) void handleFileUpload(file)
          }}
        >
          <div className="upload-icon"><UploadCloud size={32} opacity={0.6} /></div>
          <div className="upload-text">Drop resume here or click to upload</div>
          <div className="upload-hint">PDF or DOCX · Max 10MB · Add candidate first to assign</div>
        </div>
        <input ref={fileRef} type="file" accept=".pdf,.docx,.doc" style={{ display: 'none' }}
          onChange={e => { const f = e.target.files?.[0]; if (f) void handleFileUpload(f) }} />
      </div>

      {/* Candidates table */}
      <div className="card">
        <div className="card-header">
          <div className="card-title">All Candidates</div>
          <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{candidates.length} total</span>
        </div>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
            <div className="spinner" style={{ width: 32, height: 32 }} />
          </div>
        ) : candidates.length === 0 ? (
          <div className="empty-state"><div className="empty-icon"><User size={32} opacity={0.6} /></div><div className="empty-text">No candidates yet</div></div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => handleSort('name')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>Candidate {sortBy === 'name' ? (sortOrder === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} opacity={0.3} />}</div>
                </th>
                <th>Source</th>
                <th style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => handleSort('fit_score')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>Fit Score {sortBy === 'fit_score' ? (sortOrder === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} opacity={0.3} />}</div>
                </th>
                <th>Breakdown</th>
                <th style={{ cursor: 'pointer', userSelect: 'none' }} onClick={() => handleSort('flags')}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>Flags {sortBy === 'flags' ? (sortOrder === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />) : <ChevronsUpDown size={14} opacity={0.3} />}</div>
                </th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sortedCandidates.map(c => (
                scoring === c.id
                  ? <tr key={c.id}><td colSpan={6} style={{ textAlign: 'center', padding: 20 }}>
                      <div className="spinner" style={{ margin: '0 auto' }} /> Scoring {c.name}...
                    </td></tr>
                  : <CandidateRow key={c.id} candidate={c} onScore={handleScore} onRefresh={load} />
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
