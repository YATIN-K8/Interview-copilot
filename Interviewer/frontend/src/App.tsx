import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import Dashboard from './pages/Dashboard'
import CreateProject from './pages/CreateProject'
import RoleDetail from './pages/RoleDetail'
import CandidateDetail from './pages/CandidateDetail'
import InterviewRoom from './pages/InterviewRoom'
import CandidateJoin from './pages/CandidateJoin'
import { MeetingProvider } from './contexts/MeetingContext'

import { Home, FilePlus, Sparkles } from 'lucide-react'

const NAV = [
  { icon: <Home size={16} />, label: 'Dashboard', path: '/' },
  { icon: <FilePlus size={16} />, label: 'New Project', path: '/create' },
]

function Sidebar() {
  const navigate = useNavigate()
  const location = useLocation()
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <div className="logo-icon"><Sparkles size={18} strokeWidth={2.5} /></div>
        <div>
          <div className="logo-text">Antifirm</div>
          <div className="logo-sub">AI Interviewer</div>
        </div>
      </div>
      <div className="nav-section-label">Navigation</div>
      {NAV.map(n => (
        <button
          key={n.path}
          id={`nav-${n.label.toLowerCase().replace(' ', '-')}`}
          className={`nav-item ${location.pathname === n.path ? 'active' : ''}`}
          onClick={() => navigate(n.path)}
        >
          <span className="nav-icon">{n.icon}</span>
          {n.label}
        </button>
      ))}
      <div style={{ marginTop: 'auto', padding: '16px 8px 0', borderTop: '1px solid var(--border)' }}>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.6 }}>
          <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--text-secondary)' }}>All Modules Active</div>
          JD Analyzer<br />Resume Intelligence<br />Live Video Interview<br />AI Copilot &amp; Scoring
        </div>
      </div>
    </aside>
  )
}

export default function App() {
  return (
    <MeetingProvider>
      <Routes>
        {/* Candidate join page — standalone, no sidebar */}
        <Route path="/join/:candidateId" element={<CandidateJoin />} />

        {/* Main app shell with sidebar */}
        <Route path="/*" element={
          <div className="app-shell">
            <Sidebar />
            <main className="main-content">
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/create" element={<CreateProject />} />
                <Route path="/projects/:projectId/roles/:roleId" element={<RoleDetail />} />
                <Route path="/candidates/:candidateId" element={<CandidateDetail />} />
                <Route path="/interview/:candidateId" element={<InterviewRoom />} />
              </Routes>
            </main>
          </div>
        } />
      </Routes>
    </MeetingProvider>
  )
}

