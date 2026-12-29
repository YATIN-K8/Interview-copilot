"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Mic, Bookmark, Search } from "lucide-react";

export type Item = {
  id: string;
  questionText: string;
  codingKey?: string;
  category: string;
  difficulty: string;
  tags: string[];
  language: string;
};
export function QuestionLibrary({
  questions,
  saved,
  voice,
  savedView = false,
}: {
  questions: Item[];
  saved: string[];
  voice: boolean;
  savedView?: boolean;
}) {
  const router = useRouter();
  const [ids, setIds] = useState(saved);
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [filters, setFilters] = useState({ category: "", difficulty: "" });
  const [onlySaved, setOnlySaved] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(20);
  const keys = ["category", "difficulty"] as const;
  const labels = ["Category", "Level"];
  const term = search.trim().toLowerCase();
  const matches = questions.filter(
    (q) =>
      (!(onlySaved || savedView) || ids.includes(q.id)) &&
      (!role || q.tags.includes(role)) &&
      keys.every((k) => !filters[k] || q[k] === filters[k]) &&
      (!term || [q.questionText, q.category.replaceAll("_", " "), q.difficulty, ...q.tags].join(" ").toLowerCase().includes(term)),
  );
  async function act(q: Item, start: boolean, spoken = voice) {
    setBusy(q.id);
    setError("");
    const saved = !ids.includes(q.id);
    try {
      const res = await fetch(start ? "/api/training/sessions" : "/api/training/questions", {
        method: start ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          start
            ? {
                questionId: q.id,
                category: q.category,
                difficulty: q.difficulty,
                language: q.language,
                totalQuestions: 1,
                outputModality: spoken ? "voice" : "text",
              }
            : { id: q.id, saved },
        ),
      });
      if (res.status === 429) {
        setBusy("");
        setError("Practice limit reached.");
        return;
      }
      if (!res.ok) throw new Error();
      if (start) {
        router.push("/training/session/" + (await res.json()).sessionId);
        return;
      }
      setIds(saved ? [...ids, q.id] : ids.filter((id) => id !== q.id));
    } catch {
      setError("Request failed. Please try again.");
    }
    setBusy("");
  }
  if (savedView && !ids.length) return null;
  return (
    <section className="space-y-5 py-6">
      {savedView ? <h2 className="font-semibold">Saved from Question Bank · {ids.length}</h2> : <>
      <h1 className="text-3xl font-bold tracking-tight">
        {"Question bank"} · {matches.length}
      </h1>
      <p className="text-sm text-muted-foreground">Find a question by role or topic, then practice out loud or in writing.</p>
      <div className="grid grid-cols-2 gap-2 rounded-2xl border bg-card p-3 sm:flex sm:flex-wrap">
        <div className="relative col-span-2 min-w-0 sm:min-w-48 sm:flex-1"><Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted-foreground" />
        <input
          aria-label={"Search questions"}
          placeholder={"Search questions or skills"}
          className="h-10 w-full rounded-lg border bg-background pl-9 pr-10 text-sm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
          {search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")} className="absolute right-1 top-1 size-8 rounded-lg text-xl text-muted-foreground hover:bg-muted">×</button>}
        </div>
        <select
          className="h-10 min-w-0 rounded-lg border bg-background px-2 text-sm"
          aria-label="Practice role"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          <option value="">All roles</option>
          {["AI Engineer", "AI Product Manager", "AI Strategist", "Forward-Deployed Engineer"].map(label => (
            <option key={label} value={label.toLowerCase()}>{label}</option>
          ))}
        </select>
        {keys.map((k, i) => (
          <select
            className="h-10 min-w-0 rounded-lg border bg-background px-2 text-sm capitalize"
            aria-label={labels[i]}
            key={k}
            value={filters[k]}
            onChange={(e) => setFilters({ ...filters, [k]: e.target.value })}
          >
            <option value="">{labels[i]}</option>
            {Array.from(new Set(questions.map((q) => q[k]))).map((v) => (
              <option key={v} value={v}>
                {v.replace("_", " ")}
              </option>
            ))}
          </select>
        ))}
        <button
          aria-pressed={onlySaved}
          className="h-10 rounded-lg border px-3 text-sm aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          onClick={() => {
            setOnlySaved(!onlySaved);
            setRole("");
            setFilters({ category: "", difficulty: "" });
            setSearch("");
          }}
        >
          {"Saved"} ({ids.length})
        </button>
      </div>
      </>}
      {error && <p role="alert">{error}</p>}
      <a className="inline-block text-xs text-muted-foreground underline underline-offset-4" href="/practice-sources.txt" target="_blank" rel="noopener noreferrer">
        Question sources and licenses
      </a>
      {!matches.length && !error && (
        <div className="rounded-2xl border bg-card p-8 text-center">
          <h2 className="font-semibold">{onlySaved && !ids.length ? "No saved questions yet" : "No matching questions"}</h2>
          <button className="mt-3 text-sm text-link hover:underline" onClick={() => {
            setSearch(""); setRole(""); setFilters({ category: "", difficulty: "" }); setOnlySaved(false);
          }}>Browse all questions</button>
        </div>
      )}
      {matches.slice(0, limit).map((q) => (
        <article
          key={q.id}
          className="flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-4 text-sm transition-colors hover:border-ring/60 sm:gap-4 sm:p-5"
        >
          <div className="min-w-0 basis-full text-[15px] font-medium leading-6 lg:flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs font-normal capitalize text-muted-foreground">
              <span className="rounded-md bg-muted px-2 py-1 font-medium text-foreground">{q.category.replaceAll("_", " ")}</span>
              <span className="font-medium text-link">{q.difficulty}</span>
              <span>{q.tags.join(" · ").replaceAll("_", " ")}</span>
            </div>
            {q.questionText}
          </div>
          <button
            className="rounded-lg p-2 hover:bg-muted"
            disabled={!!busy}
            aria-label={ids.includes(q.id) ? "Unsave question" : "Save question"}
            aria-pressed={ids.includes(q.id)}
            onClick={() => act(q, false)}
          >
            <Bookmark className={ids.includes(q.id) ? "fill-link text-link" : ""} size={18} />
          </button>
          {q.codingKey && <a href={"/training/coding?problem="+q.codingKey}
            className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">Solve in editor</a>}
          {q.language === "en" && q.category !== "coding" && (
            <button
              disabled={!!busy}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-royal-hover"
              onClick={() => act(q, true, true)}
            >
              <Mic className="size-4" />
              Voice interview
            </button>
          )}
          <button
            disabled={!!busy}
            className="rounded-lg border px-3 py-2 text-sm hover:bg-muted"
            onClick={() => act(q, true, false)}
          >
            {busy === q.id ? "…" : "Text practice"}
          </button>
        </article>
      ))}

      {matches.length > limit && (
        <button className="mx-auto block rounded-lg border px-5 py-2 text-sm hover:bg-muted" onClick={() => setLimit(limit + 20)}>{"Show more"}</button>
      )}
    </section>
  );
}
