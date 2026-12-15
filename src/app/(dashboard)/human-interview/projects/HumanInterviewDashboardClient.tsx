"use client";

import { useRouter } from "next/navigation";
import type { ProjectSummary } from "@/lib/interviewer-client";
import { FolderOpen, Plus, TrendingUp, Users, Briefcase, Zap } from "lucide-react";

interface Props {
  summaries: ProjectSummary[];
}

export default function HumanInterviewDashboardClient({ summaries }: Props) {
  const router = useRouter();

  return (
    <div className="min-h-screen bg-background p-6 md:p-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row items-start justify-between mb-8 [&>a]:shrink-0 [&>a]:whitespace-nowrap">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Zap className="h-5 w-5 text-primary" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Human Interview Module</span>
          </div>
          <h1 className="text-3xl font-bold text-foreground">Hiring Dashboard</h1>
          <p className="text-muted-foreground mt-1">Evidence-based candidate intelligence — human decisions, AI evidence</p>
        </div>
        <button
          id="create-project-btn"
          onClick={() => router.push("/human-interview/projects/new")}
          className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-xl font-medium hover:bg-primary/90 transition-colors"
        >
          <Plus className="h-4 w-4" />
          New Project
        </button>
      </div>

      {summaries.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 border border-dashed border-border rounded-2xl bg-muted/20">
          <FolderOpen className="h-12 w-12 text-muted-foreground mb-4" strokeWidth={1} />
          <div className="text-lg font-semibold text-foreground mb-1">No projects yet</div>
          <div className="text-muted-foreground text-sm mb-6">Create your first hiring project to get started</div>
          <button
            id="empty-create-btn"
            onClick={() => router.push("/human-interview/projects/new")}
            className="flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 rounded-xl font-medium hover:bg-primary/90 transition-colors"
          >
            <Plus className="h-4 w-4" />
            Create Project
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {summaries.map((s) => (
            <div key={s.project_id} className="rounded-2xl border border-border bg-card p-6">
              {/* Project header */}
              <div className="flex items-start justify-between mb-5">
                <div>
                  <h2 className="text-xl font-semibold text-foreground">{s.project_name}</h2>
                  <p className="text-sm text-muted-foreground">{s.company}</p>
                </div>
              </div>

              {/* Roles */}
              {s.roles.map((role) => (
                <div
                  key={role.role_id}
                  className="mb-4 p-4 rounded-xl bg-muted/30 border border-border"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium text-foreground">{role.role_title}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                        {role.role_category}
                      </span>
                    </div>
                    <button
                      onClick={() => router.push(`/human-interview/projects/${s.project_id}/roles/${role.role_id}`)}
                      className="text-xs text-primary hover:underline"
                    >
                      View Role →
                    </button>
                  </div>

                  {/* Funnel */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                    {[
                      { label: "Sourced", val: role.funnel.sourced, icon: <Users className="h-3.5 w-3.5" /> },
                      { label: "Resume Parsed", val: role.funnel.resume_parsed, icon: <TrendingUp className="h-3.5 w-3.5" /> },
                      { label: "Shortlisted", val: role.funnel.shortlisted, icon: <Zap className="h-3.5 w-3.5" /> },
                      { label: "Interviewed", val: role.funnel.interviewed, icon: <Briefcase className="h-3.5 w-3.5" /> },
                    ].map(({ label, val, icon }) => (
                      <div key={label} className="text-center p-3 rounded-lg bg-background border border-border">
                        <div className="flex items-center justify-center gap-1 text-muted-foreground mb-1">{icon}<span className="text-xs">{label}</span></div>
                        <div className="text-2xl font-bold text-foreground">{val}</div>
                      </div>
                    ))}
                  </div>

                  {/* Top candidates */}
                  {role.top_candidates.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {role.top_candidates.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => router.push(`/human-interview/projects/${s.project_id}/roles/${role.role_id}#candidate-${c.id}`)}
                          className="text-xs px-3 py-1 rounded-full bg-background border border-border hover:border-primary/50 transition-colors flex items-center gap-1.5"
                        >
                          {c.has_flags && <span className="h-1.5 w-1.5 rounded-full bg-yellow-500" />}
                          {c.name}
                          {c.fit_score != null && (
                            <span className="font-semibold text-primary">{c.fit_score.toFixed(0)}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
