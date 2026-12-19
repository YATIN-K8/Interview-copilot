"use client";
import {useServiceWarm} from "@/hooks/use-service-warm";
import { waitForService } from "@/lib/service-readiness";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useTheme } from "next-themes";
import {
  Timer,
  Play,
  Send,
  ChevronLeft,
  ChevronRight,
  History,
  CodeXml,
  RotateCcw,
  Expand,
  Minimize2,
  FileText,
} from "lucide-react";
import { InterviewBrand } from "@/components/ui/antifirm-logo";
import { Button } from "@/components/ui/button";
import type { Challenge, Entry, Language } from "@/training/lib/coding/types";
import { Description, Console, type Outcome } from "./Attempt";

const Editor = dynamic(
  async () => {
    const mod = await import("@monaco-editor/react");
    mod.loader.config({ paths: { vs: "/api/training/coding/editor" } });
    return mod.default;
  },
  { ssr: false },
);

function duration(ms: number) {
  return [ms / 3600000, (ms / 60000) % 60, (ms / 1000) % 60]
    .map((v) => String(Math.floor(Math.max(0, v))).padStart(2, "0"))
    .join(":");
}
function starter(p: Challenge, lang: Language) {
  if (lang === "sql") return "-- Write your SQLite query here\n";
  if (p.native?.language === lang) return p.native.starter;
  const signature = p.fn + "(" + p.params + ")";
  return lang === "python"
    ? "def " + signature + ":\n    # Write your solution here\n    pass\n"
    : "function " + signature + " {\n    // Write your solution here\n\n}\n";
}
function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}
function Clock({
  start,
  finished,
  restart,
  busy,
}: {
  start: number;
  finished: number | null;
  restart: () => void;
  busy: boolean;
}) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (finished !== null) return;
    const t = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(t);
  }, [start, finished]);
  return (
    <button
      disabled={busy}
      onClick={restart}
      title="Restart timed attempt"
      className={
        "inline-flex items-center gap-2 font-mono text-sm " +
        (finished === null ? "" : "text-emerald-600 dark:text-emerald-300")
      }
    >
      <Timer size={16} />
      {duration(finished ?? now - start)}
    </button>
  );
}
type Props = { challenges: Challenge[]; userId: string };
export function CodingRoom({ challenges, userId }: Props) {
  const prefix = "antifirm.coding." + userId + ".";
  const [id, choose] = useState<number | null>(null);
  const [behavior, setBehavior] = useState(false);
  const [language, setLanguage] = useState<Language>("python");
  useEffect(() => {
    const key =
      new URLSearchParams(window.location.search).get("problem") ||
      read(prefix + "problem", "");
    const saved = key
      ? challenges.findIndex((p) => p.fn === key)
      : read(prefix + "current", 0);
    choose(Number.isInteger(saved) && challenges[saved] ? saved : 0);
    setLanguage(
      read<string>(prefix + "lang", "python") === "javascript"
        ? "javascript"
        : "python",
    );
  }, [prefix, challenges]);
  if (id === null) return <p className="p-5">Opening coding practice…</p>;
  const native = challenges[id].native;
  const useNative = !!native && !behavior;
  return (
    <Room
      key={id + "-" + useNative}
      {...{ id, userId, challenges }}
      language={
        challenges[id].schema ? "sql" : useNative ? native.language : language
      }
      prefix={prefix + challenges[id].fn + (useNative ? ".native." : ".")}
      change={(i, l) => {
        choose(i);
        setBehavior(i === id && !!native && l !== native.language);
        if (l === "python" || l === "javascript") setLanguage(l);
        window.history.replaceState(null, "", "?problem=" + challenges[i].fn);
        try {
          localStorage.setItem(
            prefix + "problem",
            JSON.stringify(challenges[i].fn),
          );
          if (l === "python" || l === "javascript")
            localStorage.setItem(prefix + "lang", JSON.stringify(l));
        } catch {}
      }}
    />
  );
}
function Room({
  id,
  userId,
  challenges,
  prefix,
  language,
  change,
}: Props & {
  id: number;
  prefix: string;
  language: Language;
  change: (id: number, language: Language) => void;
}) {
  const base = challenges[id];
  const n = base.native;
  const p: Challenge =
    n && n.language === language
      ? {
          ...base,
          params: "Check",
          description:
            base.title +
            " · " +
            (language === "angular"
              ? "Angular / TypeScript"
              : language === "java"
                ? "Java"
                : "TypeScript"),
          detail: n.detail,
          examples: n.examples,
          constraints: [
            "Keep the supplied class names, signatures and imports.",
            "Run checks two examples. Submit also checks private cases.",
          ],
        }
      : base;
  const { resolvedTheme } = useTheme();
  const [code, setCode] = useState(() =>
    read(prefix + language, starter(p, language)),
  );
  const [start, setStart] = useState(() => read(prefix + "start", Date.now()));
  const [finished, setFinished] = useState(() =>
    read<number | null>(prefix + "finished", null),
  );
  const [history, setHistory] = useState(() =>
    read<Entry[]>(prefix + "entries", []),
  );
  const [showHistory, viewHistory] = useState(false);
  const [expanded, expand] = useState(false);
  const [ready, setReady] = useState(false);
  const [stored, setStored] = useState(true);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const warmMessage = useServiceWarm("judge");
  const busy = !!outcome?.pending;
  const runButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    try {
      localStorage.setItem(prefix + "start", JSON.stringify(start));
    } catch {
      setStored(false);
    }
  }, [prefix, start]);
  function save(key: string, value: unknown) {
    try {
      localStorage.setItem(prefix + key, JSON.stringify(value));
    } catch {
      setStored(false);
    }
  }
  function edit(text: string) {
    setCode(text);
    save(language, text);
    setOutcome(null);
  }
  function reset(clock: boolean) {
    if (
      !window.confirm(
        clock
          ? "Restart the timer and restore starter code? Past submissions will be retained."
          : "Restore starter code for this language?",
      )
    )
      return;
    if (clock) {
      setStart(Date.now());
      setFinished(null);
      save("finished", null);
    }
    edit(starter(p, language));
  }
  async function execute(submit: boolean) {
    if (busy || !ready) return;
    const date = Date.now(),
      ms = date - start;
    setOutcome({ pending: true });
    try {
      await waitForService("judge");
      const res = await fetch("/api/training/coding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, fn: p.fn, userId, language, code, submit }),
        signal: AbortSignal.timeout(process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND?.includes("judge") ? 210000 : 75000),
      });
      if (res.redirected) {
        setOutcome({ error: "Sign in again and reload coding practice." });
        return;
      }
      const data = await res.json();
      if (!res.ok || !Array.isArray(data) || !data.length) {
        setOutcome({ error: data?.error || "No results returned." });
        return;
      }
      setOutcome({ rows: data, submitted: submit });
      if (!submit) return;
      const passed = data.filter((r) => r.correct).length;
      if (passed === data.length && finished === null) {
        setFinished(ms);
        save("finished", ms);
      }
      const entries = [
        { date, ms, passed, total: data.length, language, code },
        ...history,
      ].slice(0, 15);
      setHistory(entries);
      save("entries", entries);
    } catch {
      setOutcome({
        error: "Could not complete this run. Your code is still in the editor.",
      });
    }
  }
  const icon = "rounded-md p-2 hover:bg-muted disabled:opacity-40";
  const panel =
    "flex min-h-0 min-w-0 flex-col overflow-hidden rounded-2xl border bg-card";
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground md:h-dvh">
      <header className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background px-3 py-3 sm:gap-4 sm:px-5">
        <Link href="/training/dashboard" aria-label="Back to Practice">
          <InterviewBrand />
        </Link>
        <Link
          className="hidden border-l pl-4 text-sm text-muted-foreground hover:text-foreground lg:block"
          href="/training/dashboard"
        >
          Practice
        </Link>
        <select
          aria-label="Coding practice"
          disabled={busy}
          value={id}
          onChange={(e) => change(Number(e.target.value), language)}
          className="min-w-0 max-w-[calc(100%-3rem)] rounded-lg bg-background p-1 text-sm font-medium md:max-w-44 lg:max-w-72"
        >
          {challenges.map((q, i) => (
            <option key={q.fn} value={i}>
              {q.title}
            </option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          {warmMessage && <span role="status" className="text-xs">{warmMessage}</span>}
          <Clock
            start={start}
            finished={finished}
            restart={() => reset(true)}
            busy={busy}
          />
          <Button
            variant="outline"
            ref={runButton}
            disabled={busy || !ready}
            onClick={() => execute(false)}
          >
            <Play size={15} />
            Run
          </Button>
          <Button disabled={busy || !ready} onClick={() => execute(true)}>
            <Send size={15} />
            Submit
          </Button>
        </div>
      </header>
      <div
        className={
          "grid min-h-0 flex-1 gap-3 p-3 " +
          (expanded
            ? "grid-cols-1"
            : "md:grid-cols-[minmax(0,41fr)_minmax(0,59fr)]")
        }
      >
        {!expanded && (
          <section className={panel + " max-h-[53dvh] md:max-h-none"}>
            <nav className="flex items-center gap-2 border-b px-3 text-xs sm:text-sm">
              {["Problem", "Submissions"].map((name, i) => (
                <button
                  key={name}
                  onClick={() => viewHistory(!!i)}
                  className={
                    "inline-flex h-12 items-center gap-1.5 " +
                    (!!i === showHistory
                      ? "border-b-2 border-indicator"
                      : "text-muted-foreground")
                  }
                >
                  {i ? <History size={15} /> : <FileText size={15} />}
                  {name}
                </button>
              ))}
              <div className="ml-auto flex items-center">
                <button
                  aria-label="Previous challenge"
                  className={icon}
                  disabled={busy || id === 0}
                  onClick={() => change(id - 1, language)}
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="hidden text-xs text-muted-foreground lg:inline">
                  {id + 1} / {challenges.length}
                </span>
                <button
                  aria-label="Next challenge"
                  className={icon}
                  disabled={busy || id === challenges.length - 1}
                  onClick={() => change(id + 1, language)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </nav>
            <article
              key={String(showHistory)}
              className="overflow-y-auto p-5 text-sm leading-relaxed lg:p-6"
            >
              {!showHistory ? (
                <Description p={p} solved={finished !== null} />
              ) : (
                <>
                  <h1 className="mb-4 text-xl font-semibold">{p.title}</h1>
                  {!history.length && (
                    <p>Submit a solution to see your results here.</p>
                  )}
                  {history.map((h) => (
                    <details
                      className="mb-3 rounded-xl border bg-background p-3"
                      key={h.date}
                    >
                      <summary className="cursor-pointer">
                        <strong
                          className={
                            h.total === h.passed
                              ? "text-emerald-600 dark:text-emerald-300"
                              : "text-red-500"
                          }
                        >
                          {h.total === h.passed ? "Accepted" : "Failed"}
                        </strong>{" "}
                        · {h.passed}/{h.total} · {h.language} · {duration(h.ms)}
                      </summary>
                      <p className="my-2 text-xs text-muted-foreground">
                        {new Date(h.date).toLocaleString()}
                      </p>
                      <pre className="whitespace-pre-wrap break-all">
                        {h.code}
                      </pre>
                    </details>
                  ))}
                </>
              )}
            </article>
          </section>
        )}
        <div className="flex h-[85dvh] min-h-0 min-w-0 flex-col gap-3 md:h-auto">
          <section className={panel + " flex-1"}>
            <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3 text-sm">
              <CodeXml size={17} className="text-link" />
              Code
              <select
                aria-label="Programming language"
                disabled={busy}
                className="ml-auto rounded-lg border bg-background p-1.5 text-xs"
                value={language}
                onChange={(e) => {
                  const lang = e.target.value as Language;
                  setCode(read(prefix + lang, starter(p, lang)));
                  setOutcome(null);
                  change(id, lang);
                }}
              >
                {p.schema ? (
                  <option value="sql">SQL (SQLite)</option>
                ) : (
                  <>
                    {n && (
                      <option value={n.language}>
                        {n.language === "angular"
                          ? "Angular · TypeScript"
                          : n.language === "java"
                            ? "Java"
                            : "TypeScript"}
                      </option>
                    )}
                    <option value="python">
                      Python 3{n ? " · behavior" : ""}
                    </option>
                    <option value="javascript">
                      JavaScript{n ? " · behavior" : ""}
                    </option>
                  </>
                )}
              </select>
              <button
                aria-label="Restore starter code"
                className={icon}
                disabled={busy}
                onClick={() => reset(false)}
              >
                <RotateCcw size={16} />
              </button>
              <button
                aria-label="Toggle expanded editor"
                className={icon}
                onClick={() => expand(!expanded)}
              >
                {expanded ? <Minimize2 size={16} /> : <Expand size={16} />}
              </button>
            </div>
            <div className="min-h-0 flex-1">
              <Editor
                value={code}
                language={language === "angular" ? "typescript" : language}
                theme={resolvedTheme === "dark" ? "vs-dark" : "light"}
                onChange={(v) => edit(v ?? "")}
                onMount={(ed, m) => {
                  setReady(true);
                  ed.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.Enter, () =>
                    runButton.current?.click(),
                  );
                }}
                options={{
                  readOnly: busy,
                  minimap: { enabled: false },
                  fontSize: 14,
                  lineHeight: 24,
                  tabSize: 4,
                  scrollBeyondLastLine: false,
                  wordWrap: "on",
                  lineNumbersMinChars: 3,
                  padding: { top: 14 },
                }}
              />
            </div>
            <div className="border-t px-4 py-2 text-xs text-muted-foreground">
              {stored
                ? "Autosaved in this browser"
                : "Browser storage unavailable"}{" "}
              · Ctrl + Enter to run
            </div>
          </section>
          <Console
            key={busy ? "pending" : outcome ? "result" : "cases"}
            p={p}
            outcome={outcome}
          />
        </div>
      </div>
    </div>
  );
}
