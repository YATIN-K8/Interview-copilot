const fs = require('fs');
const path = require('path');

const replaceInFile = (file, replacements) => {
  let content = fs.readFileSync(file, 'utf8');
  let original = content;
  for (const { target, replacement } of replacements) {
    content = content.replace(target, replacement);
  }
  if (content !== original) {
    fs.writeFileSync(file, content, 'utf8');
    console.log(`Fixed ${file}`);
  }
};

replaceInFile('./src/app/api/interviewer/interview/route.ts', [
  { target: 'const { id, candidate_id, role_id, status, type, scheduled_at, aural_interview_id } = await req.json();', replacement: 'const { id, candidate_id, role_id, status, type, scheduled_at } = await req.json();' },
  { target: 'const { candidate_id, role_id, type, scheduled_at, aural_interview_id } = await req.json();', replacement: 'const { candidate_id, role_id, type, scheduled_at } = await req.json();' }
]);

replaceInFile('./src/app/api/interviewer/jd/route.ts', [
  { target: 'import { listProjects, createProject, listRoles, createRole } from "@/lib/interviewer-server";', replacement: 'import { listProjects, createProject } from "@/lib/interviewer-server";' }
]);

replaceInFile('./src/app/api/interviewer/meeting/route.ts', [
  { target: 'import { AccessToken, VideoGrant } from "livekit-server-sdk";', replacement: 'import { AccessToken } from "livekit-server-sdk";' },
  { target: 'const { room, participant_name, is_moderator } = await req.json();', replacement: 'const { room, participant_name } = await req.json();' }
]);

replaceInFile('./src/app/api/interviewer/resume/route.ts', [
  { target: 'const pathname = url.pathname;', replacement: '' }
]);

replaceInFile('./src/app/human-interview/join/[candidateId]/page.tsx', [
  { target: 'const [candidate, setCandidate] = useState<any>(null);', replacement: 'const [candidate, setCandidate] = useState<Record<string, unknown> | null>(null);' },
  { target: 'const [interview, setInterview] = useState<any>(null);', replacement: 'const [interview, setInterview] = useState<Record<string, unknown> | null>(null);' },
  { target: 'if (!(cand as any)?.candidate?.id) throw new Error("Candidate not found");', replacement: 'if (!(cand as Record<string, unknown>)?.candidate) throw new Error("Candidate not found");' },
  { target: 'const candidateName = (candidate as any)?.candidate?.name || "Candidate";', replacement: 'const candidateName = ((candidate as Record<string, unknown>)?.candidate as { name?: string })?.name || "Candidate";' }
]);

replaceInFile('./src/app/interview/join/[candidateId]/page.tsx', [
  { target: 'const [candidate, setCandidate] = useState<any>(null);', replacement: 'const [candidate, setCandidate] = useState<Record<string, unknown> | null>(null);' },
  { target: 'const cand = await apiClient.getCandidate(candidateId) as any;', replacement: 'const cand = await apiClient.getCandidate(candidateId) as Record<string, unknown>;' },
  { target: 'if (!cand?.candidate?.id) throw new Error("Candidate not found");', replacement: 'if (!(cand?.candidate as Record<string, unknown>)?.id) throw new Error("Candidate not found");' },
  { target: 'const candidateName = (candidate as any)?.candidate?.name || "Candidate";', replacement: 'const candidateName = ((candidate as Record<string, unknown>)?.candidate as { name?: string })?.name || "Candidate";' }
]);

replaceInFile('./src/components/human-interview/CopilotPanel.tsx', [
  { target: 'key={i} className={`cp-suggestion-card ${w}`} onClick={() => onUseSuggestion(s.question)}', replacement: 'key={i} className={`cp-suggestion-card`} onClick={() => onUseSuggestion(s.question)}' },
  { target: 'import { MessageSquare, Sparkles, ChevronRight, FileText, CheckCircle } from "lucide-react";', replacement: 'import { MessageSquare, Sparkles, ChevronRight, FileText } from "lucide-react";' },
  { target: 'const [w, setW] = useState("");', replacement: '' },
  { target: 'className={`cp-suggestion-card ${w}`}', replacement: 'className={`cp-suggestion-card`}' },
  { target: 'style={{ animationDelay: `${i * 0.1}s` }}', replacement: 'style={{ animationDelay: `${i * 0.1}s` }}' },
  { target: 'No transcription yet. Once you or the candidate speaks, it will appear here.', replacement: 'No transcription yet. Once you or the candidate speaks, it will appear here.' },
  { target: 'Click "Get Suggestions" to have the Copilot analyze the conversation and suggest follow-up questions.', replacement: 'Click &quot;Get Suggestions&quot; to have the Copilot analyze the conversation and suggest follow-up questions.' },
  { target: 'No transcription yet. Once you or the candidate speaks, it will appear here.', replacement: 'No transcription yet. Once you or the candidate speaks, it will appear here.' },
  { target: 'Copilot hasn\'t suggested any questions yet.', replacement: 'Copilot hasn&apos;t suggested any questions yet.' },
  { target: 'Copilot hasn\'t generated a scorecard yet.', replacement: 'Copilot hasn&apos;t generated a scorecard yet.' },
  { target: 'You haven\'t added any questions yet.', replacement: 'You haven&apos;t added any questions yet.' },
  { target: '(e.g. "suggest a question about their system design experience")', replacement: '(e.g. &quot;suggest a question about their system design experience&quot;)' }
]);

replaceInFile('./src/components/human-interview/MeetingControls.tsx', [
  { target: 'import { Mic, MicOff, Video, VideoOff, MonitorUp, StopCircle, MessageSquare, Flag, Users } from "lucide-react";', replacement: 'import { Mic, MicOff, Video, VideoOff, MonitorUp, StopCircle, MessageSquare, Flag } from "lucide-react";' },
  { target: 'currentSpeaker,', replacement: '' },
  { target: 'onToggleSpeaker,', replacement: '' },
  { target: 'onTriggerCopilot,', replacement: '' },
  { target: 'flagReason,', replacement: '' }
]);

replaceInFile('./src/components/human-interview/MeetingPanel.tsx', [
  { target: 'const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare]) as any[];', replacement: 'const tracks = useTracks([Track.Source.Camera, Track.Source.ScreenShare]) as Record<string, unknown>[];' },
  { target: 'participant: any;', replacement: 'participant: Record<string, unknown>;' },
  { target: 'trackRef: any;', replacement: 'trackRef: Record<string, unknown>;' }
]);

replaceInFile('./src/components/human-interview/ResumePanel.tsx', [
  { target: 'const role = (data as any)?.role;', replacement: 'const role = (data as Record<string, unknown>)?.role as Record<string, unknown>;' },
  { target: 'const candidate = (data as any)?.candidate;', replacement: 'const candidate = (data as Record<string, unknown>)?.candidate as Record<string, unknown>;' },
  { target: 'const resume = (data as any)?.resume;', replacement: 'const resume = (data as Record<string, unknown>)?.resume as Record<string, unknown>;' },
  { target: 'const parsed = (data as any)?.parsed_resume;', replacement: 'const parsed = (data as Record<string, unknown>)?.parsed_resume as Record<string, unknown>;' },
  { target: 'const verification = (data as any)?.verification_results;', replacement: 'const verification = (data as Record<string, unknown>)?.verification_results as Record<string, unknown>;' },
  { target: 'claims.map((c: any, i: number)', replacement: 'claims.map((c: Record<string, unknown>, i: number)' },
  { target: 'c.evidence.map((e: any, j: number)', replacement: 'c.evidence.map((e: Record<string, unknown>, j: number)' }
]);

replaceInFile('./src/components/interview/interview-mode-modal.tsx', [
  { target: 'const [projects, setProjects] = useState<any[]>([]);', replacement: 'const [projects, setProjects] = useState<Record<string, unknown>[]>([]);' }
]);

replaceInFile('./src/components/layout/sidebar.tsx', [
  { target: 'import { LayoutDashboard, Users, FileText, Settings, Video, BrainCircuit, PlayCircle, LogOut } from "lucide-react";', replacement: 'import { LayoutDashboard, Users, FileText, Settings, Video, LogOut } from "lucide-react";' }
]);

console.log("Fixes applied!");
