import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiClient, type FitScoreWeights } from '../api/client'
import { AlertTriangle, Search, Check, Rocket, ArrowLeft, ArrowRight, UploadCloud, FileText } from 'lucide-react'

const DEFAULT_WEIGHTS: Record<string, number> = {
  'Skill Relevance': 30,
  'Project Relevance': 30,
  'Experience Relevance': 40,
}

export default function CreateProject() {
  const navigate = useNavigate()
  const [step, setStep] = useState<1 | 2>(1)
  const [project, setProject] = useState({ name: '', company: '', headcount: 1 })
  const [role, setRole] = useState({ title: '', jd_text: '' })
  const [weights, setWeights] = useState<FitScoreWeights>(DEFAULT_WEIGHTS)
  const [jdPreview, setJdPreview] = useState<{ rubric: { must_haves: string[]; preferred: string[]; key_skills: string[]; role_category: string; domain: string }; warnings: string[] } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [inputMethod, setInputMethod] = useState<'text' | 'file'>('text')
  const [uploadingFile, setUploadingFile] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [textInputMode, setTextInputMode] = useState<'single' | 'multiple'>('single')
  const [multipleRequirements, setMultipleRequirements] = useState<string[]>([''])

  const updateMultipleRequirement = (index: number, value: string) => {
    const newReqs = [...multipleRequirements]
    newReqs[index] = value
    setMultipleRequirements(newReqs)
    setRole(r => ({ ...r, jd_text: newReqs.filter(req => req.trim() !== '').map((req, i) => `Requirement ${i + 1}:\n${req}`).join('\n\n') }))
  }

  const addRequirement = () => setMultipleRequirements(prev => [...prev, ''])
  
  const removeRequirement = (index: number) => {
    const newReqs = multipleRequirements.filter((_, i) => i !== index)
    if (newReqs.length === 0) newReqs.push('')
    setMultipleRequirements(newReqs)
    setRole(r => ({ ...r, jd_text: newReqs.filter(req => req.trim() !== '').map((req, i) => `Requirement ${i + 1}:\n${req}`).join('\n\n') }))
  }

  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0)
  const remainingWeight = Math.max(0, 100 - weightSum)

  const handleAddWeight = () => {
    const newName = prompt("Enter the name of the new weight dimension:")
    if (newName && newName.trim() !== "") {
        if (weights[newName]) {
            alert("This weight dimension already exists.")
            return
        }
        setWeights(prev => ({ ...prev, [newName]: 0 }))
    }
  }

  const handleRemoveWeight = (key: string) => {
    const newWeights = { ...weights }
    delete newWeights[key]
    setWeights(newWeights)
  }

  async function handleAnalyzeJD() {
    if (!role.jd_text || !role.title) { setError('Enter a role title and JD text first.'); return }
    setLoading(true); setError('')
    try {
      const result = await apiClient.analyzeJD(role.jd_text, role.title)
      setJdPreview(result)
    } catch {
      setError('JD analysis failed. Make sure the backend is running.')
    } finally { setLoading(false) }
  }

  async function handleCreate() {
    if (Math.abs(weightSum - 100) > 0.01) { setError('Weights must sum to 100'); return }
    setLoading(true); setError('')
    try {
      const p = await apiClient.createProject(project)
      await apiClient.createRole(p.id, { ...role, weights })
      navigate('/')
    } catch {
      setError('Failed to create project. Make sure the backend is running.')
    } finally { setLoading(false) }
  }

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true)
    } else if (e.type === "dragleave") {
      setDragActive(false)
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      await handleFileUpload(e.dataTransfer.files[0])
    }
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      await handleFileUpload(e.target.files[0])
    }
  }

  async function handleFileUpload(file: File) {
    setUploadingFile(true)
    setError('')
    try {
      const result = await apiClient.parseJDFile(file)
      setRole(r => ({ ...r, jd_text: result.text }))
      if (!role.title) {
        const cleanName = file.name.replace(/\.[^/.]+$/, "").replace(/[_-]/g, " ")
        setRole(r => ({ ...r, title: cleanName.split(' ').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') }))
      }
      setInputMethod('text')
      setTextInputMode('single')
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to extract text from the file. Make sure it is a valid PDF, DOCX, or TXT file.')
    } finally {
      setUploadingFile(false)
    }
  }

  return (
    <div style={{ maxWidth: 800 }}>
      <div className="page-header">
        <h1 className="page-title">New Hiring Project</h1>
        <p className="page-subtitle">Define the role and let AI extract the hiring rubric from your JD</p>
      </div>

      {/* Step tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 28 }}>
        {[
          { n: 1 as const, label: '1. Project & Role' },
          { n: 2 as const, label: '2. Scoring Weights' },
        ].map(s => (
          <button
            key={s.n}
            id={`step-tab-${s.n}`}
            className={`btn ${step === s.n ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setStep(s.n)}
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && <div className="alert alert-danger" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AlertTriangle size={14} /> {error}</div>}

      {step === 1 && (
        <div className="fade-in">
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-title" style={{ marginBottom: 20 }}>Project Details</div>
            <div className="grid-2">
              <div className="form-group">
                <label htmlFor="project-name" className="form-label">Project Name</label>
                <input id="project-name" className="form-input" placeholder="e.g. ML Platform Team Q3 2026"
                  value={project.name} onChange={e => setProject(p => ({ ...p, name: e.target.value }))} />
              </div>
              <div className="form-group">
                <label htmlFor="company-name" className="form-label">Company</label>
                <input id="company-name" className="form-input" placeholder="e.g. Antifirm"
                  value={project.company} onChange={e => setProject(p => ({ ...p, company: e.target.value }))} />
              </div>
              <div className="form-group">
                <label htmlFor="headcount" className="form-label">Headcount</label>
                <input id="headcount" className="form-input" type="number" min={1}
                  value={project.headcount} onChange={e => setProject(p => ({ ...p, headcount: +e.target.value }))} />
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title" style={{ marginBottom: 20 }}>Role & Job Description</div>
            <div className="form-group">
              <label htmlFor="role-title" className="form-label">Role Title</label>
              <input id="role-title" className="form-input" placeholder="e.g. Senior ML Engineer"
                value={role.title} onChange={e => setRole(r => ({ ...r, title: e.target.value }))} />
            </div>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <label htmlFor={inputMethod === "file" ? "jd-file-picker" : textInputMode === "single" ? "jd-text" : "requirement-0"} className="form-label" style={{ marginBottom: 0 }}>Job Description / Requirements</label>
                <div style={{ display: 'flex', gap: 4, background: 'var(--bg-base)', padding: 3, borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{
                      padding: '4px 10px',
                      fontSize: 12,
                      borderRadius: 'calc(var(--radius-md) - 2px)',
                      background: inputMethod === 'text' ? 'var(--bg-elevated)' : 'transparent',
                      color: inputMethod === 'text' ? 'var(--text-primary)' : 'var(--text-muted)',
                      border: 'none'
                    }}
                    onClick={() => setInputMethod('text')}
                  >
                    Paste Text
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{
                      padding: '4px 10px',
                      fontSize: 12,
                      borderRadius: 'calc(var(--radius-md) - 2px)',
                      background: inputMethod === 'file' ? 'var(--bg-elevated)' : 'transparent',
                      color: inputMethod === 'file' ? 'var(--text-primary)' : 'var(--text-muted)',
                      border: 'none'
                    }}
                    onClick={() => setInputMethod('file')}
                  >
                    Upload Document
                  </button>
                </div>
              </div>

              {inputMethod === 'text' ? (
                <div className="fade-in">
                  <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${textInputMode === 'single' ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ 
                        fontSize: 12, padding: '4px 12px', 
                        background: textInputMode === 'single' ? 'var(--accent-glow)' : 'transparent', 
                        color: textInputMode === 'single' ? 'var(--accent-light)' : 'var(--text-muted)', 
                        border: textInputMode === 'single' ? '1px solid var(--accent)' : '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)'
                      }}
                      onClick={() => setTextInputMode('single')}
                    >
                      Combined Description
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${textInputMode === 'multiple' ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ 
                        fontSize: 12, padding: '4px 12px', 
                        background: textInputMode === 'multiple' ? 'var(--accent-glow)' : 'transparent', 
                        color: textInputMode === 'multiple' ? 'var(--accent-light)' : 'var(--text-muted)', 
                        border: textInputMode === 'multiple' ? '1px solid var(--accent)' : '1px solid var(--border)',
                        borderRadius: 'var(--radius-sm)'
                      }}
                      onClick={() => {
                        if (textInputMode !== 'multiple') {
                           const parts = role.jd_text.split(/Requirement \d+:\n|\n\n+/).map(s => s.trim()).filter(Boolean);
                           if (parts.length > 0 && (multipleRequirements.length === 0 || (multipleRequirements.length === 1 && multipleRequirements[0] === ''))) {
                               setMultipleRequirements(parts);
                           } else if (multipleRequirements.length === 0) {
                               setMultipleRequirements(['']);
                           }
                        }
                        setTextInputMode('multiple');
                      }}
                    >
                      Individual Requirements
                    </button>
                  </div>

                  {textInputMode === 'single' ? (
                    <textarea
                      id="jd-text"
                      className="form-textarea fade-in"
                      style={{ minHeight: 200 }}
                      placeholder="Paste the full job description here. AI will extract must-haves, skills, and scoring rubric..."
                      value={role.jd_text}
                      onChange={e => setRole(r => ({ ...r, jd_text: e.target.value }))}
                    />
                  ) : (
                    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      {multipleRequirements.map((req, i) => (
                        <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                          <textarea
                            className="form-textarea"
                            style={{ minHeight: 80, flex: 1, padding: '12px' }}
                            id={"requirement-" + i} aria-label={"Requirement " + (i+1)} placeholder={`Requirement ${i + 1}`}
                            value={req}
                            onChange={(e) => updateMultipleRequirement(i, e.target.value)}
                          />
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary"
                            style={{ padding: '6px 8px', color: 'var(--danger)', borderColor: 'var(--border)', marginTop: 4 }}
                            onClick={() => removeRequirement(i)}
                            title="Remove Requirement"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        style={{ alignSelf: 'flex-start', marginTop: 4, background: 'var(--bg-elevated)', borderStyle: 'dashed' }}
                        onClick={addRequirement}
                      >
                        + Add Requirement
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="fade-in">
                  <div role="button" tabIndex={0}
                aria-label="Upload job description"
                onKeyDown={(event) => {
                  if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault()
                    event.currentTarget.click()
                  }
                }}
                    className={`upload-zone ${dragActive ? 'drag-over' : ''}`}
                    onDragEnter={handleDrag}
                    onDragOver={handleDrag}
                    onDragLeave={handleDrag}
                    onDrop={handleDrop}
                    onClick={() => document.getElementById('jd-file-picker')?.click()}
                    style={{ padding: '40px 20px', minHeight: 200, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}
                  >
                    <input 
                      id="jd-file-picker" 
                      type="file" 
                      accept=".pdf,.docx,.doc,.txt" 
                      style={{ display: 'none' }} 
                      onChange={handleFileChange} 
                    />
                    {uploadingFile ? (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                        <span className="spinner" style={{ width: 32, height: 32 }} />
                        <div className="upload-text" style={{ fontSize: 14 }}>Extracting JD requirements...</div>
                        <div className="upload-hint" style={{ fontSize: 12 }}>Parsing document content via parser service</div>
                      </div>
                    ) : (
                      <>
                        <div className="upload-icon" style={{ marginBottom: 12 }}>
                          <UploadCloud size={36} style={{ color: 'var(--accent)' }} />
                        </div>
                        <div className="upload-text" style={{ fontSize: 14, fontWeight: 500 }}>
                          Drag & drop your JD file here, or <span style={{ color: 'var(--accent-light)', textDecoration: 'underline' }}>browse</span>
                        </div>
                        <div className="upload-hint" style={{ fontSize: 12, marginTop: 4, color: 'var(--text-muted)' }}>
                          Supports PDF, DOCX, and TXT files
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
            <button
              id="analyze-jd-btn"
              className="btn btn-secondary"
              onClick={handleAnalyzeJD}
              disabled={loading}
            >
              {loading ? <><span className="spinner" />Analyzing JD...</> : <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Search size={16} /> Preview AI Extraction</span>}
            </button>

            {jdPreview && (
              <div className="fade-in" style={{ marginTop: 20, padding: 20, background: 'var(--bg-elevated)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', gap: 10, marginBottom: 12, alignItems: 'center' }}>
                  <span style={{ fontWeight: 600, fontSize: 14 }}>Extracted Rubric</span>
                  <span className={`badge badge-${jdPreview.rubric.role_category}`}>{jdPreview.rubric.role_category}</span>
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{jdPreview.rubric.domain}</span>
                </div>
                <div className="grid-2" style={{ gap: 16 }}>
                  <div>
                    <div className="section-title">Must-Haves ({jdPreview.rubric.must_haves.length})</div>
                    {jdPreview.rubric.must_haves.map((m, i) => (
                      <div key={i} style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        <Check size={14} /> {m}
                      </div>
                    ))}
                  </div>
                  <div>
                    <div className="section-title">Key Skills</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {jdPreview.rubric.key_skills.map((s, i) => (
                        <span key={i} className="claim-tag claim-verified">{s}</span>
                      ))}
                    </div>
                  </div>
                </div>
                {jdPreview.warnings.length > 0 && (
                  <div className="alert alert-warning" style={{ marginTop: 12 }}>
                    {jdPreview.warnings.join(' | ')}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
            <button id="next-step-btn" className="btn btn-primary" onClick={() => setStep(2)}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>Next: Scoring Weights <ArrowRight size={14} /></span>
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="fade-in">
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-header">
              <div>
                <div className="card-title">Fit Score Weights</div>
                <div className="card-subtitle">Customize how the AI weighs each dimension. Must sum to 100.</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                <span className={`badge ${Math.abs(weightSum - 100) < 0.01 ? 'badge-success' : 'badge-danger'}`}>
                  Total: {weightSum}%
                </span>
                {Math.abs(weightSum - 100) > 0.01 && (
                    <span style={{ fontSize: 11, color: 'var(--danger)', fontWeight: 600 }}>
                        {weightSum > 100 ? `${(weightSum - 100).toFixed(0)}% over` : `${(100 - weightSum).toFixed(0)}% missing`}
                    </span>
                )}
              </div>
            </div>
            {Object.keys(weights).map(key => (
              <div key={key} className="score-bar-row">
                <div className="score-bar-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  {key}
                  <button type="button" className="btn btn-sm" style={{ padding: '2px 4px', color: 'var(--text-muted)', border: 'none', background: 'transparent' }} onClick={() => handleRemoveWeight(key)}>×</button>
                </div>
                <input
                  id={`weight-${key}`}
                  type="range" min={0} max={100} step={5}
                  value={weights[key]}
                  onChange={e => setWeights(w => ({ ...w, [key]: +e.target.value }))}
                  style={{ flex: 1, accentColor: 'var(--accent)' }}
                />
                <div className="score-bar-value">{weights[key]}%</div>
              </div>
            ))}
            <button type="button" className="btn btn-sm btn-secondary" style={{ marginTop: 16 }} onClick={handleAddWeight}>+ Add Weight</button>
          </div>

          <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
            <button id="back-btn" className="btn btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: 6 }} onClick={() => setStep(1)}><ArrowLeft size={14} /> Back</button>
            <button
              id="create-project-submit"
              className="btn btn-primary"
              onClick={handleCreate}
              disabled={loading || Math.abs(weightSum - 100) > 0.01}
            >
              {loading ? <><span className="spinner" />Creating...</> : <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Rocket size={16} /> Create Project</span>}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
