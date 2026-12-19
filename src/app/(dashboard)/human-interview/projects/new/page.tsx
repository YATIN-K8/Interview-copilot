"use client";
import {useServiceWarm} from "@/hooks/use-service-warm";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/interviewer-client";
import { AlertTriangle, Search, Check, Rocket, ArrowLeft, ArrowRight, UploadCloud } from "lucide-react";

const DEFAULT_WEIGHTS: Record<string, number> = {
  "Skill Relevance": 30,
  "Project Relevance": 30,
  "Experience Relevance": 40,
};

export default function CreateProjectPage() {
  useServiceWarm("meet");
  const router = useRouter();
  const searchParams = useSearchParams();
  // Support quick-launch from Antifirm mode modal
  const antifirmId = searchParams.get("antifirm_id");
  const prefilledRole = searchParams.get("role") ?? "";
  const prefilledCandidate = searchParams.get("candidate") ?? "";

  const [step, setStep] = useState<1 | 2>(1);
  const [project, setProject] = useState({ name: prefilledRole || "", company: "", headcount: 1 });
  const [role, setRole] = useState({ title: prefilledRole, jd_text: "" });
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [jdPreview, setJdPreview] = useState<{
    rubric: { must_haves: string[]; preferred: string[]; key_skills: string[]; role_category: string; domain: string };
    warnings: string[];
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [inputMethod, setInputMethod] = useState<"text" | "file">("text");
  const [uploadingFile, setUploadingFile] = useState(false);

  const weightSum = Object.values(weights).reduce((a, b) => a + b, 0);

  async function handleAnalyzeJD() {
    if (!role.jd_text || !role.title) { setError("Enter a role title and JD text first."); return; }
    setLoading(true); setError("");
    try {
      const result = await apiClient.analyzeJD(role.jd_text, role.title);
      setJdPreview(result);
    } catch (e: unknown) {
      setError("JD analysis failed: " + String(e));
    } finally { setLoading(false); }
  }

  async function handleCreate() {
    if (Math.abs(weightSum - 100) > 0.01) { setError("Weights must sum to 100"); return; }
    setLoading(true); setError("");
    try {
      const p = await apiClient.createProject({ name: project.name, company: project.company, headcount: project.headcount });
      const r = await apiClient.createRole(p.id, { title: role.title, jd_text: role.jd_text, weights });

      // If launched from Antifirm with a candidate name, quick-create the candidate too
      if (prefilledCandidate && antifirmId) {
        const cand = await apiClient.addCandidate({ role_id: r.id, name: prefilledCandidate, source: "antifirm_ai" });
        await apiClient.startInterview((cand as { id: string }).id);
        router.push(`/human-interview/interview/${(cand as { id: string }).id}`);
        return;
      }

      router.push("/human-interview/projects");
    } catch (e: unknown) {
      setError("Failed to create project: " + String(e));
    } finally { setLoading(false); }
  }

  async function handleFileUpload(file: File) {
    setUploadingFile(true); setError("");
    try {
      const form = new FormData(); form.append("file", file);
      const res = await fetch("/api/interviewer/jd?action=parse-file", { method: "POST", body: form });
      const data = await res.json();
      if (data.text) {
        setRole((r) => ({ ...r, jd_text: data.text }));
        setInputMethod("text");
      }
    } catch (e: unknown) {
      setError("Failed to extract text: " + String(e));
    } finally { setUploadingFile(false); }
  }

  return (
    <div className="min-h-screen bg-background p-6 md:p-8 max-w-3xl">
      <div className="mb-8">
        <button onClick={() => router.back()} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors">
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>
        <h1 className="text-3xl font-bold text-foreground">New Hiring Project</h1>
        <p className="text-muted-foreground mt-1">Define the role and let AI extract the hiring rubric from your JD</p>
      </div>

      {/* Step tabs */}
      <div className="flex gap-2 mb-8">
        {[{ n: 1 as const, label: "1. Project & Role" }, { n: 2 as const, label: "2. Scoring Weights" }].map((s) => (
          <button
            key={s.n}
            id={`step-tab-${s.n}`}
            onClick={() => setStep(s.n)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors ${step === s.n ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-destructive/10 border border-destructive/30 text-destructive rounded-xl p-3 mb-6 text-sm">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-6">
          {/* Project Details */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-base font-semibold mb-5">Project Details</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "Project Name", id: "project-name", value: project.name, placeholder: "e.g. ML Platform Q3 2026", onChange: (v: string) => setProject((p) => ({ ...p, name: v })) },
                { label: "Company", id: "company-name", value: project.company, placeholder: "e.g. Acme Corp", onChange: (v: string) => setProject((p) => ({ ...p, company: v })) },
              ].map(({ label, id, value, placeholder, onChange }) => (
                <div key={id}>
                  <label className="block text-sm font-medium text-foreground mb-1.5">{label}</label>
                  <input id={id} className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
                </div>
              ))}
              <div>
                <label htmlFor="headcount" className="block text-sm font-medium text-foreground mb-1.5">Headcount</label>
                <input id="headcount" type="number" min={1} className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" value={project.headcount} onChange={(e) => setProject((p) => ({ ...p, headcount: +e.target.value }))} />
              </div>
            </div>
          </div>

          {/* Role & JD */}
          <div className="rounded-2xl border border-border bg-card p-6">
            <h2 className="text-base font-semibold mb-5">Role & Job Description</h2>
            <div className="mb-4">
              <label htmlFor="role-title" className="block text-sm font-medium text-foreground mb-1.5">Role Title</label>
              <input id="role-title" className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" placeholder="e.g. Senior ML Engineer" value={role.title} onChange={(e) => setRole((r) => ({ ...r, title: e.target.value }))} />
            </div>

            {/* Input method toggle */}
            <div className="flex gap-2 mb-3">
              {["text", "file"].map((m) => (
                <button key={m} type="button" onClick={() => setInputMethod(m as "text" | "file")}
                  className={`px-3 py-1 text-xs rounded-lg border transition-colors ${inputMethod === m ? "bg-primary/10 border-primary/30 text-primary" : "border-border text-muted-foreground"}`}>
                  {m === "text" ? "Paste Text" : "Upload Document"}
                </button>
              ))}
            </div>

            {inputMethod === "text" ? (
              <textarea id="jd-text" className="w-full bg-background border border-border rounded-xl px-3 py-2 text-sm min-h-[180px] focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y"
                placeholder="Paste the full job description here. AI will extract must-haves, skills, and scoring rubric..."
                value={role.jd_text} onChange={(e) => setRole((r) => ({ ...r, jd_text: e.target.value }))} />
            ) : (
              <div role="button" tabIndex={0}
                aria-label="Upload job description"
                onKeyDown={(event) => {
                  if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                    event.preventDefault()
                    event.currentTarget.click()
                  }
                }}
                className="border-2 border-dashed border-border rounded-xl p-10 flex flex-col items-center justify-center cursor-pointer hover:border-primary/40 transition-colors"
                onClick={() => document.getElementById("jd-file-picker")?.click()}
              >
                <input id="jd-file-picker" type="file" accept=".pdf,.docx,.doc,.txt" className="hidden" onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])} />
                {uploadingFile ? (
                  <div className="flex flex-col items-center gap-3">
                    <div className="h-7 w-7 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    <p className="text-sm text-muted-foreground">Extracting JD requirements...</p>
                  </div>
                ) : (
                  <>
                    <UploadCloud className="h-9 w-9 text-primary mb-3" />
                    <p className="text-sm font-medium text-foreground">Drop your JD file here or browse</p>
                    <p className="text-xs text-muted-foreground mt-1">Supports PDF, DOCX, and TXT</p>
                  </>
                )}
              </div>
            )}

            <button id="analyze-jd-btn" onClick={handleAnalyzeJD} disabled={loading}
              className="mt-4 flex items-center gap-2 px-4 py-2 rounded-xl border border-border bg-muted/50 text-sm font-medium hover:bg-muted transition-colors disabled:opacity-50">
              {loading ? <><div className="h-4 w-4 border border-primary border-t-transparent rounded-full animate-spin" />Analyzing...</> : <><Search className="h-4 w-4" />Preview AI Extraction</>}
            </button>

            {jdPreview && (
              <div className="mt-5 p-4 rounded-xl bg-muted/30 border border-border">
                <div className="flex items-center gap-2 mb-3">
                  <span className="font-semibold text-sm">Extracted Rubric</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">{jdPreview.rubric.role_category}</span>
                  <span className="text-xs text-muted-foreground">{jdPreview.rubric.domain}</span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Must-Haves ({jdPreview.rubric.must_haves.length})</div>
                    {jdPreview.rubric.must_haves.map((m, i) => (
                      <div key={i} className="flex items-start gap-1.5 text-xs text-foreground mb-1.5"><Check className="h-3.5 w-3.5 text-green-500 shrink-0 mt-0.5" />{m}</div>
                    ))}
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Key Skills</div>
                    <div className="flex flex-wrap gap-1.5">
                      {jdPreview.rubric.key_skills.map((s, i) => (
                        <span key={i} className="text-xs px-2 py-0.5 rounded-full bg-green-500/10 text-green-500 border border-green-500/20">{s}</span>
                      ))}
                    </div>
                  </div>
                </div>
                {jdPreview.warnings.length > 0 && (
                  <div className="mt-3 flex items-center gap-2 bg-yellow-500/10 border border-yellow-500/20 text-yellow-600 rounded-lg p-2 text-xs">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />{jdPreview.warnings.join(" | ")}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end">
            <button id="next-step-btn" onClick={() => setStep(2)}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-xl font-medium hover:bg-primary/90 transition-colors">
              Next: Scoring Weights <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-start justify-between mb-5">
              <div>
                <h2 className="text-base font-semibold">Fit Score Weights</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Customize how AI weighs each dimension. Must sum to 100.</p>
              </div>
              <span className={`text-sm font-bold px-2.5 py-1 rounded-lg ${Math.abs(weightSum - 100) < 0.01 ? "bg-green-500/10 text-green-500" : "bg-destructive/10 text-destructive"}`}>
                Total: {weightSum}%
              </span>
            </div>

            {Object.keys(weights).map((key) => (
              <div key={key} className="flex items-center gap-3 mb-3">
                <span className="text-sm text-foreground w-48 shrink-0">{key}</span>
                <input id={`weight-${key}`} type="range" min={0} max={100} step={5}
                  value={weights[key]} onChange={(e) => setWeights((w) => ({ ...w, [key]: +e.target.value }))}
                  className="flex-1 accent-primary" />
                <span className="text-sm font-semibold text-foreground w-12 text-right">{weights[key]}%</span>
                <button type="button" onClick={() => { const w = { ...weights }; delete w[key]; setWeights(w); }}
                  className="text-muted-foreground hover:text-destructive transition-colors text-lg leading-none">×</button>
              </div>
            ))}

            <button type="button" onClick={() => { const name = prompt("New weight dimension name:"); if (name?.trim()) setWeights((w) => ({ ...w, [name]: 0 })); }}
              className="mt-2 text-xs px-3 py-1.5 rounded-lg border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors">
              + Add Weight
            </button>
          </div>

          <div className="flex items-center gap-3 justify-end">
            <button id="back-btn" onClick={() => setStep(1)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-colors">
              <ArrowLeft className="h-4 w-4" /> Back
            </button>
            <button id="create-project-submit" onClick={handleCreate} disabled={loading || Math.abs(weightSum - 100) > 0.01}
              className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-xl font-medium hover:bg-primary/90 transition-colors disabled:opacity-50">
              {loading ? <><div className="h-4 w-4 border border-primary-foreground border-t-transparent rounded-full animate-spin" />Creating...</> : <><Rocket className="h-4 w-4" />Create Project</>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
