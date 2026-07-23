const fs = require('fs');

const files = {
  './src/app/api/interviewer/interview/route.ts': [
    { regex: /const \{ aural_interview_id,\s*/g, replace: 'const { ' }
  ],
  './src/app/api/interviewer/jd/route.ts': [
    { regex: /listRoles,\s*/g, replace: '' },
    { regex: /createRole(,\s*)?/g, replace: '' }
  ],
  './src/app/api/interviewer/meeting/route.ts': [
    { regex: /,\s*VideoGrant/g, replace: '' },
    { regex: /,\s*is_moderator/g, replace: '' }
  ],
  './src/app/api/interviewer/resume/route.ts': [
    { regex: /const pathname = url\.pathname;\s*/g, replace: '' }
  ],
  './src/app/human-interview/join/[candidateId]/page.tsx': [
    { regex: /useState<any>/g, replace: 'useState<Record<string, unknown> | null>' },
    { regex: /\(cand as any\)\?/g, replace: '(cand as Record<string, unknown>)?' },
    { regex: /\(candidate as any\)\?/g, replace: '((candidate as Record<string, unknown>)?.candidate as { name?: string })?' }
  ],
  './src/app/interview/join/[candidateId]/page.tsx': [
    { regex: /useState<any>/g, replace: 'useState<Record<string, unknown> | null>' },
    { regex: /as any;/g, replace: 'as Record<string, unknown>;' },
    { regex: /!cand\?\.candidate\?\.id/g, replace: '!((cand?.candidate as Record<string, unknown>)?.id)' },
    { regex: /\(candidate as any\)\?/g, replace: '((candidate as Record<string, unknown>)?.candidate as { name?: string })?' }
  ],
  './src/components/human-interview/CopilotPanel.tsx': [
    { regex: /const \[w, setW\] = useState\(""\);\s*/g, replace: '' },
    { regex: /\$\{w\}/g, replace: '' },
    { regex: /"suggest a question about their system design experience"/g, replace: '&quot;suggest a question about their system design experience&quot;' },
    { regex: /"Get Suggestions"/g, replace: '&quot;Get Suggestions&quot;' },
    { regex: /Copilot hasn't/g, replace: 'Copilot hasn&apos;t' },
    { regex: /haven't/g, replace: 'haven&apos;t' }
  ],
  './src/components/human-interview/MeetingControls.tsx': [
    { regex: /,\s*Users/g, replace: '' },
    { regex: /currentSpeaker,\s*onToggleSpeaker,\s*onTriggerCopilot,\s*flagReason,/g, replace: '' },
    { regex: /,\s*currentSpeaker/g, replace: '' },
    { regex: /,\s*onToggleSpeaker/g, replace: '' },
    { regex: /,\s*onTriggerCopilot/g, replace: '' },
    { regex: /,\s*flagReason/g, replace: '' }
  ],
  './src/components/human-interview/MeetingPanel.tsx': [
    { regex: /as any\[\]/g, replace: 'as Record<string, unknown>[]' },
    { regex: /participant:\s*any/g, replace: 'participant: Record<string, unknown>' },
    { regex: /trackRef:\s*any/g, replace: 'trackRef: Record<string, unknown>' }
  ],
  './src/components/human-interview/ResumePanel.tsx': [
    { regex: /as any\)/g, replace: 'as Record<string, unknown>)' },
    { regex: /c:\s*any/g, replace: 'c: Record<string, unknown>' },
    { regex: /e:\s*any/g, replace: 'e: Record<string, unknown>' }
  ],
  './src/components/interview/interview-mode-modal.tsx': [
    { regex: /useState<any\[\]>/g, replace: 'useState<Record<string, unknown>[]>' }
  ],
  './src/components/layout/sidebar.tsx': [
    { regex: /,\s*BrainCircuit/g, replace: '' },
    { regex: /,\s*PlayCircle/g, replace: '' }
  ]
};

for (const [file, rules] of Object.entries(files)) {
  if (!fs.existsSync(file)) continue;
  let content = fs.readFileSync(file, 'utf8');
  let changed = false;
  for (const rule of rules) {
    if (content.match(rule.regex)) {
      content = content.replace(rule.regex, rule.replace);
      changed = true;
    }
  }
  if (changed) {
    fs.writeFileSync(file, content, 'utf8');
    console.log(`Updated ${file}`);
  }
}
