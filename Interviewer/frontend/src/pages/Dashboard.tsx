import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiClient, type Project, type ProjectSummary } from '../api/client'
import { FunnelCard } from '../components'
import { FolderOpen } from 'lucide-react'

export default function Dashboard() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<Project[]>([])
  const [summaries, setSummaries] = useState<ProjectSummary[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const ps = await apiClient.getProjects()
        setProjects(ps)
        const sums = await Promise.all(ps.map(p => apiClient.getProjectSummary(p.id)))
        setSummaries(sums)
      } catch (_) {
        // Backend may not be running — show empty state
      } finally {
        setLoading(false)
      }
    }
    void load()
  }, [])

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h1 className="page-title">Hiring Dashboard</h1>
          <p className="page-subtitle">Evidence-based candidate intelligence — human decisions, AI evidence</p>
        </div>
        <button
          id="create-project-btn"
          className="btn btn-primary"
          onClick={() => navigate('/create')}
        >
          + New Project
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 80 }}>
          <div className="spinner" style={{ width: 36, height: 36 }} />
        </div>
      ) : summaries.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <div className="empty-icon"><FolderOpen size={48} strokeWidth={1} /></div>
            <div className="empty-text">No projects yet</div>
            <div className="empty-hint">Create your first hiring project to get started</div>
            <button
              id="empty-create-btn"
              className="btn btn-primary"
              style={{ marginTop: 20 }}
              onClick={() => navigate('/create')}
            >
              Create Project
            </button>
          </div>
        </div>
      ) : (
        summaries.map(s => <FunnelCard key={s.project_id} summary={s} />)
      )}
    </div>
  )
}
