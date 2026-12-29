"use client";

/**
 * RoleDetail — Candidate pipeline page for a specific role.
 * Shows all candidates, allows resume upload and fit scoring.
 * Ported from Antifirm's RoleDetail.tsx.
 * Route: /human-interview/projects/[projectId]/roles/[roleId]
 */

import { useCallback, useEffect, useState, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { apiClient, type ICandidate } from "@/lib/interviewer-client";
import {
  ArrowLeft,
  UploadCloud,
  User,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  Video,
  Star,
  AlertTriangle,
  Loader2,
} from "lucide-react";

type SortKey = "name" | "fit_score" | "flags";
type SortOrder = "asc" | "desc";

export default function RoleDetailPage() {
  const router = useRouter();
  const params = useParams<{ projectId: string; roleId: string }>();
  const roleId = params?.roleId ?? "";

  const [candidates, setCandidates] = useState<ICandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [scoring, setScoring] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [addForm, setAddForm] = useState({ name: "", email: "", source: "manual" });
  const [showAdd, setShowAdd] = useState(false);
  const [pendingCandidate, setPendingCandidate] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState("");
  const [sortBy, setSortBy] = useState<SortKey>("fit_score");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSort = (field: SortKey) => {
    if (sortBy === field) setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    else { setSortBy(field); setSortOrder("desc"); }
  };

  const sortedCandidates = [...candidates].sort((a, b) => {
    if (sortBy === "name") {
      return sortOrder === "asc"
        ? a.name.toLowerCase().localeCompare(b.name.toLowerCase())
        : b.name.toLowerCase().localeCompare(a.name.toLowerCase());
    } else if (sortBy === "fit_score") {
      const aV = a.fit_score ?? -1, bV = b.fit_score ?? -1;
      return sortOrder === "asc" ? aV - bV : bV - aV;
    } else {
      const aV = (a.verification_flags?.length ?? 0), bV = (b.verification_flags?.length ?? 0);
      return sortOrder === "asc" ? aV - bV : bV - aV;
    }
  });

  const load = useCallback(async () => {
    if (!roleId) return;
    try { setCandidates(await apiClient.getCandidates(roleId)); } catch {}
    setLoading(false);
  }, [roleId]);

  useEffect(() => { void load(); }, [load]);

  async function handleAddCandidate(e: React.FormEvent) {
    e.preventDefault();
    const c = await apiClient.addCandidate({ role_id: roleId, ...addForm });
    setPendingCandidate(c.id);
    setShowAdd(false);
    setAddForm({ name: "", email: "", source: "manual" });
    setUploadStatus("Candidate added. Now upload their resume below.");
    load();
  }

  async function handleFileUpload(file: File, candidateId?: string) {
    const cid = candidateId || pendingCandidate;
    if (!cid) { setUploadStatus("Select or create a candidate first."); return; }
    setUploadStatus("Uploading & parsing resume...");
    try {
      const result = await apiClient.uploadResume(cid, file);
      setUploadStatus(
        `✓ Parsed: ${result.total_claims ?? "?"} claims found (${result.claims_with_evidence ?? "?"} with evidence). Click "Score" to compute Fit Score.`
      );
      load();
    } catch { setUploadStatus("Upload failed."); }
  }

  async function handleScore(candidateId: string) {
    setScoring(candidateId);
    setUploadStatus("");
    try {
      await apiClient.scoreCandidate(candidateId);
      await load();
    } catch {
      setUploadStatus("Scoring failed. Check the resume and select Score to retry.");
    } finally {
      setScoring(null);
    }
  }

  const SortIcon = ({ field }: { field: SortKey }) =>
    sortBy === field
      ? sortOrder === "asc" ? <ChevronUp size={14} /> : <ChevronDown size={14} />
      : <ChevronsUpDown size={14} style={{ opacity: 0.3 }} />;

  const fitColor = (score: number | null) => {
    if (score === null) return "hsl(var(--muted-foreground))";
    if (score >= 75) return "#10b981";
    if (score >= 55) return "#f59e0b";
    return "#ef4444";
  };

  return (
    <div style={{ padding: "24px", maxWidth: 1100, margin: "0 auto" }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28 }}>
        <div>
          <button
            onClick={() => router.push(`/human-interview/projects`)}
            style={{
              display: "flex", alignItems: "center", gap: 6, marginBottom: 10,
              background: "none", border: "none", color: "hsl(var(--muted-foreground))", cursor: "pointer",
              fontSize: 13, padding: "4px 0", transition: "color 0.15s",
            }}
            onMouseEnter={e => (e.currentTarget.style.color = "hsl(var(--foreground))")}
            onMouseLeave={e => (e.currentTarget.style.color = "hsl(var(--muted-foreground))")}
          >
            <ArrowLeft size={14} /> Back to Projects
          </button>
          <h1 style={{ fontSize: 24, fontWeight: 700, color: "hsl(var(--foreground))", margin: 0 }}>Role Candidates</h1>
          <p style={{ fontSize: 14, color: "hsl(var(--muted-foreground))", margin: "6px 0 0" }}>
            Upload resumes and compute evidence-based Fit Scores
          </p>
        </div>
        <button
          id="add-candidate-btn"
          onClick={() => setShowAdd(s => !s)}
          style={{
            padding: "10px 20px", borderRadius: 10, border: "none", cursor: "pointer",
            background: "linear-gradient(135deg, hsl(var(--royal)), hsl(var(--royal-edge)))", color: "white",
            fontSize: 14, fontWeight: 600, display: "flex", alignItems: "center", gap: 8, transition: "opacity 0.2s",
          }}
          onMouseEnter={e => (e.currentTarget.style.opacity = "0.85")}
          onMouseLeave={e => (e.currentTarget.style.opacity = "1")}
        >
          <User size={16} /> Add Candidate
        </button>
      </div>

      {/* Add Candidate Form */}
      {showAdd && (
        <div style={{
          marginBottom: 24, padding: 20, borderRadius: 12,
          background: "hsl(var(--foreground) / 0.03)", border: "1px solid hsl(var(--royal-icon) / 0.2)",
        }}>
          <div style={{ fontWeight: 600, fontSize: 14, color: "hsl(var(--foreground))", marginBottom: 16 }}>Register Candidate</div>
          <form onSubmit={handleAddCandidate} style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
            {[
              { label: "Name *", id: "cand-name", key: "name", placeholder: "Full Name", required: true },
              { label: "Email", id: "cand-email", key: "email", placeholder: "email@example.com", required: false },
            ].map(f => (
              <div key={f.key} style={{ display: "flex", flexDirection: "column", gap: 6, flex: "1 1 180px" }}>
                <label htmlFor={f.id} style={{ fontSize: 12, color: "hsl(var(--muted-foreground))", fontWeight: 500 }}>{f.label}</label>
                <input
                  id={f.id} required={f.required} placeholder={f.placeholder}
                  value={addForm[f.key as keyof typeof addForm]}
                  onChange={e => setAddForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                  style={{
                    padding: "9px 12px", borderRadius: 8, fontSize: 13, color: "hsl(var(--foreground))",
                    background: "hsl(var(--foreground) / 0.05)", border: "1px solid hsl(var(--foreground) / 0.1)", outline: "none",
                  }}
                />
              </div>
            ))}
            <button
              id="save-candidate-btn" type="submit"
              style={{
                padding: "10px 20px", borderRadius: 8, border: "none", cursor: "pointer",
                background: "linear-gradient(135deg, hsl(var(--royal)), hsl(var(--royal-edge)))", color: "white", fontSize: 13, fontWeight: 600,
              }}
            >
              Save Candidate
            </button>
          </form>
        </div>
      )}

      {/* Upload Zone */}
      <div style={{ marginBottom: 24, padding: 20, borderRadius: 12, background: "hsl(var(--foreground) / 0.02)", border: "1px solid hsl(var(--foreground) / 0.07)" }}>
        <div style={{ fontWeight: 600, fontSize: 14, color: "hsl(var(--foreground))", marginBottom: 12 }}>Upload Resume</div>
        {uploadStatus && (
          <div role="status" style={{
            marginBottom: 12, padding: "10px 14px", borderRadius: 8, fontSize: 13,
            background: uploadStatus.startsWith("✓") ? "rgba(16,185,129,0.1)" : "rgba(245,158,11,0.1)",
            border: `1px solid ${uploadStatus.startsWith("✓") ? "rgba(16,185,129,0.3)" : "rgba(245,158,11,0.3)"}`,
            color: uploadStatus.startsWith("✓") ? "#10b981" : "#f59e0b",
          }}>{uploadStatus}</div>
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
          onClick={() => fileRef.current?.click()}
          onDragOver={e => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={e => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) void handleFileUpload(f); }}
          style={{
            border: `2px dashed ${dragOver ? "hsl(var(--indicator))" : "hsl(var(--foreground) / 0.12)"}`,
            borderRadius: 10, padding: "32px 20px", textAlign: "center", cursor: "pointer",
            background: dragOver ? "hsl(var(--royal-icon) / 0.06)" : "transparent",
            transition: "all 0.2s",
          }}
        >
          <UploadCloud size={32} style={{ margin: "0 auto 10px", color: "hsl(var(--muted-foreground))", display: "block" }} />
          <div style={{ fontSize: 14, color: "hsl(var(--muted-foreground))", marginBottom: 4 }}>Drop resume here or click to upload</div>
          <div style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>PDF or DOCX · Max 10MB · Add candidate first to assign</div>
        </div>
        <input ref={fileRef} type="file" accept=".pdf,.docx,.doc" style={{ display: "none" }}
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void handleFileUpload(f); }} />
      </div>

      {/* Candidates Table */}
      <div style={{ borderRadius: 12, overflow: "hidden", border: "1px solid hsl(var(--foreground) / 0.07)", background: "hsl(var(--foreground) / 0.02)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid hsl(var(--foreground) / 0.07)" }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: "hsl(var(--foreground))" }}>All Candidates</div>
          <span style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>{candidates.length} total</span>
        </div>

        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 48 }}>
            <Loader2 size={28} style={{ color: "hsl(var(--link))", animation: "spin 0.7s linear infinite" }} />
          </div>
        ) : candidates.length === 0 ? (
          <div style={{ textAlign: "center", padding: 48, color: "hsl(var(--muted-foreground))" }}>
            <User size={32} style={{ margin: "0 auto 12px", opacity: 0.3, display: "block" }} />
            <div style={{ fontSize: 14 }}>No candidates yet. Add one above.</div>
          </div>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr style={{ borderBottom: "1px solid hsl(var(--foreground) / 0.07)" }}>
                {[
                  { key: "name", label: "Candidate" },
                  { key: null, label: "Source" },
                  { key: "fit_score", label: "Fit Score" },
                  { key: null, label: "Breakdown" },
                  { key: "flags", label: "Flags" },
                  { key: null, label: "Actions" },
                ].map((col, i) => (
                  <th
                    key={i}
                    onClick={col.key ? () => handleSort(col.key as SortKey) : undefined}
                    style={{
                      padding: "12px 16px", textAlign: "left", fontSize: 11, fontWeight: 600,
                      textTransform: "uppercase", letterSpacing: "0.06em", color: "hsl(var(--muted-foreground))",
                      cursor: col.key ? "pointer" : "default", userSelect: "none",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                      {col.label}
                      {col.key && <SortIcon field={col.key as SortKey} />}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedCandidates.map(c => (
                scoring === c.id ? (
                  <tr key={c.id} style={{ borderBottom: "1px solid hsl(var(--foreground) / 0.05)" }}>
                    <td colSpan={6} style={{ textAlign: "center", padding: 20, color: "hsl(var(--link))" }}>
                      <Loader2 size={18} style={{ display: "inline", animation: "spin 0.7s linear infinite", marginRight: 8 }} />
                      Scoring {c.name}...
                    </td>
                  </tr>
                ) : (
                  <tr key={c.id} id={`candidate-${c.id}`} style={{ borderBottom: "1px solid hsl(var(--foreground) / 0.05)", transition: "background 0.15s" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "hsl(var(--foreground) / 0.025)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
                  >
                    {/* Name */}
                    <td style={{ padding: "14px 16px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div style={{
                          width: 32, height: 32, borderRadius: "50%",
                          background: "linear-gradient(135deg, hsl(var(--royal)), hsl(var(--royal-edge)))",
                          display: "flex", alignItems: "center", justifyContent: "center",
                          fontSize: 13, fontWeight: 700, color: "white", flexShrink: 0,
                        }}>
                          {c.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 600, color: "hsl(var(--foreground))" }}>{c.name}</div>
                          {c.email && <div style={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}>{c.email}</div>}
                        </div>
                      </div>
                    </td>
                    {/* Source */}
                    <td style={{ padding: "14px 16px" }}>
                      <span style={{
                        padding: "2px 8px", borderRadius: 12, fontSize: 11, fontWeight: 600,
                        background: "hsl(var(--foreground) / 0.06)", color: "hsl(var(--muted-foreground))",
                        border: "1px solid hsl(var(--foreground) / 0.08)",
                      }}>
                        {c.source || "manual"}
                      </span>
                    </td>
                    {/* Fit Score */}
                    <td style={{ padding: "14px 16px" }}>
                      {c.fit_score !== null ? (
                        <span style={{
                          fontSize: 15, fontWeight: 800, color: fitColor(c.fit_score),
                        }}>
                          {c.fit_score.toFixed(0)}
                        </span>
                      ) : (
                        <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>—</span>
                      )}
                    </td>
                    {/* Breakdown */}
                    <td style={{ padding: "14px 16px", maxWidth: 160 }}>
                      {c.fit_score_breakdown && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                          {Object.entries(c.fit_score_breakdown).slice(0, 3).map(([k, v]) => (
                            <div key={k} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                              <span style={{ fontSize: 9, color: "hsl(var(--muted-foreground))", width: 60, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textTransform: "capitalize" }}>
                                {k.replace(/_/g, " ")}
                              </span>
                              <div style={{ flex: 1, height: 2, background: "hsl(var(--foreground) / 0.06)", borderRadius: 1 }}>
                                <div style={{ width: `${v}%`, height: "100%", background: "hsl(var(--royal))", borderRadius: 1 }} />
                              </div>
                              <span style={{ fontSize: 9, color: "hsl(var(--muted-foreground))", width: 18, textAlign: "right" }}>{v.toFixed(0)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    {/* Flags */}
                    <td style={{ padding: "14px 16px" }}>
                      {c.verification_flags?.length > 0 ? (
                        <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12, color: "#f59e0b" }}>
                          <AlertTriangle size={12} /> {c.verification_flags.length}
                        </span>
                      ) : (
                        <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>—</span>
                      )}
                    </td>
                    {/* Actions */}
                    <td style={{ padding: "14px 16px" }}>
                      <div style={{ display: "flex", gap: 8 }}>
                        {c.resume_uploaded && (
                          <button
                            onClick={() => handleScore(c.id)}
                            style={{
                              padding: "6px 12px", borderRadius: 7, border: "none", cursor: "pointer",
                              background: "hsl(var(--royal-icon) / 0.1)", color: "hsl(var(--link))", fontSize: 12, fontWeight: 600,
                              display: "flex", alignItems: "center", gap: 4, transition: "all 0.15s",
                            }}
                            onMouseEnter={e => (e.currentTarget.style.background = "hsl(var(--royal-icon) / 0.2)")}
                            onMouseLeave={e => (e.currentTarget.style.background = "hsl(var(--royal-icon) / 0.1)")}
                          >
                            <Star size={12} /> Score
                          </button>
                        )}
                        <button
                          onClick={() => router.push(c.report_id ? `/human-interview/report/${c.report_id}` : `/human-interview/interview/${c.id}`)}
                          style={{
                            padding: "6px 12px", borderRadius: 7, border: "none", cursor: "pointer",
                            background: "rgba(16,185,129,0.1)", color: "#10b981", fontSize: 12, fontWeight: 600,
                            display: "flex", alignItems: "center", gap: 4, transition: "all 0.15s",
                          }}
                          onMouseEnter={e => (e.currentTarget.style.background = "rgba(16,185,129,0.2)")}
                          onMouseLeave={e => (e.currentTarget.style.background = "rgba(16,185,129,0.1)")}
                        >
                          <Video size={12} /> {c.report_id ? "Open report" : "Interview"}
                        </button>
                        <button
                          onClick={() => { setPendingCandidate(c.id); fileRef.current?.click(); }}
                          style={{
                            padding: "6px 12px", borderRadius: 7, border: "none", cursor: "pointer",
                            background: "hsl(var(--foreground) / 0.05)", color: "hsl(var(--muted-foreground))", fontSize: 12, fontWeight: 600,
                            display: "flex", alignItems: "center", gap: 4, transition: "all 0.15s",
                          }}
                          onMouseEnter={e => (e.currentTarget.style.background = "hsl(var(--foreground) / 0.09)")}
                          onMouseLeave={e => (e.currentTarget.style.background = "hsl(var(--foreground) / 0.05)")}
                        >
                          <UploadCloud size={12} /> Resume
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              ))}
            </tbody>
          </table>
        )}
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
