import { useState } from "react";
import type { Challenge, Result } from "@/training/lib/coding/types";
import { ListChecks, Terminal, Minus, Plus } from "lucide-react";
const format = (v: unknown) => JSON.stringify(v);
const input = (p: Challenge, i: number) =>
  p.examples[i][0]
    .map((v, j) => p.params.split(", ")[j] + " = " + format(v))
    .join(", ");
export function Description({ p, solved }: { p: Challenge; solved: boolean }) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{p.title}</h1>
      <div className="mt-3 flex items-center gap-2 text-xs font-medium">
        <span
          className={
            "rounded-full px-3 py-1 " +
            (p.level === "Easy"
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-300")
          }
        >
          {p.level}
        </span>
        <span className="rounded-full bg-muted px-3 py-1">{p.topic}</span>
        {solved && (
          <span className="text-emerald-600 dark:text-emerald-300">
            ✓ Solved
          </span>
        )}
      </div>
      <p className="mt-5">{p.description}</p>
      <p className="mt-3">{p.detail}</p>
      {p.schema && (
        <pre className="mt-3 whitespace-pre-wrap break-words rounded-xl border bg-background p-3 text-xs">
          {p.schema.replaceAll("; ", ";\n")}
        </pre>
      )}
      {p.examples.map(([, answer, note], i) => (
        <div key={i} className="mt-6">
          <h2 className="font-semibold">Example {i + 1}</h2>
          <pre className="my-2 whitespace-pre-wrap break-words rounded-xl border bg-background p-3 text-[13px]">
            <span className="text-muted-foreground">Input: </span>
            {input(p, i)}
            {"\n"}
            <span className="text-muted-foreground">Output: </span>
            {format(answer)}
          </pre>
          <p className="text-[13px] text-muted-foreground">{note}</p>
        </div>
      ))}
      <h2 className="mt-6 font-semibold">Constraints</h2>
      <ul className="list-disc space-y-1 pl-5">
        {p.constraints.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <details className="mt-5 border-t pt-4">
        <summary className="cursor-pointer text-link">Reveal hint</summary>
        {p.hint}
      </details>
    </>
  );
}
export type Outcome = {
  rows?: Result[];
  submitted?: boolean;
  error?: string;
  pending?: boolean;
};
export function Console({
  p,
  outcome,
}: {
  p: Challenge;
  outcome: Outcome | null;
}) {
  const [show, setShow] = useState(!!outcome);
  const [small, setSmall] = useState(false);
  const rows = show ? outcome?.rows : undefined;
  const [index, select] = useState(
    Math.max(0, rows?.findIndex((r) => !r.correct) ?? 0),
  );
  const r = rows?.[index],
    passed = rows?.filter((x) => x.correct).length;
  const field = (key: string, value: string) => (
    <div className="mt-2">
      <div className="mb-1 text-xs text-muted-foreground">{key}</div>
      <pre className="whitespace-pre-wrap break-all rounded-lg bg-muted px-3 py-2 text-[13px]">
        {value}
      </pre>
    </div>
  );
  return (
    <section
      className={
        "flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-card " +
        (small ? "h-12" : "h-[34dvh] min-h-56")
      }
    >
      <nav className="flex min-h-12 items-center gap-4 border-b px-4 text-sm">
        {["Test cases", "Results"].map((name, i) => (
          <button
            key={name}
            className={
              "inline-flex h-12 items-center gap-2 " +
              (show === !!i
                ? "border-b-2 border-indicator text-foreground"
                : "text-muted-foreground")
            }
            onClick={() => {
              setSmall(false);
              setShow(!!i);
              select(0);
            }}
          >
            {i ? <Terminal size={16} /> : <ListChecks size={16} />}
            {name}
          </button>
        ))}
        <button
          className="ml-auto p-2"
          aria-label="Toggle test panel"
          onClick={() => setSmall(!small)}
        >
          {small ? <Plus size={16} /> : <Minus size={16} />}
        </button>
      </nav>
      <div className="overflow-y-auto p-4 text-sm" aria-live="polite">
        {show && !rows ? (
          outcome?.pending ? (
            "Running your code…"
          ) : (
            (outcome?.error ?? "Run your code to see results here.")
          )
        ) : (
          <>
            {rows && (
              <div className="mb-3 flex flex-wrap gap-3">
                <strong
                  className={
                    passed === rows.length
                      ? "text-emerald-600 dark:text-emerald-300"
                      : "text-red-500"
                  }
                >
                  {passed === rows.length
                    ? outcome?.submitted
                      ? "Accepted"
                      : "Examples passed"
                    : rows.find((x) => !x.correct)?.status}
                </strong>
                {passed} / {rows.length} passed{" "}
                <span className="text-muted-foreground">
                  Peak {Math.max(...rows.map((x) => x.ms))} ms ·{" "}
                  {(Math.max(...rows.map((x) => x.kb)) / 1024).toFixed(1)} MB
                </span>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {Array.from(
                { length: rows?.length ?? p.examples.length },
                (_, i) => (
                  <button
                    key={i}
                    onClick={() => select(i)}
                    aria-pressed={index === i}
                    className="rounded-lg border bg-muted px-3 py-1.5 text-xs font-medium aria-pressed:border-indicator aria-pressed:text-link"
                  >
                    {rows && (
                      <span
                        className={
                          rows[i].correct
                            ? "text-emerald-600 dark:text-emerald-300"
                            : "text-red-500"
                        }
                      >
                        {rows[i].correct ? "✓ " : "✕ "}
                      </span>
                    )}
                    {i < p.examples.length
                      ? "Case " + (i + 1)
                      : "Hidden " + (i - p.examples.length + 1)}
                  </button>
                ),
              )}
            </div>
            {r?.hidden ? (
              <p className="mt-4">{r.status} · Hidden test case</p>
            ) : (
              <>
                {field("Input", input(p, index))}
                {r &&
                  field(
                    r.error ? "Error" : "Your output",
                    r.error || r.actual || "No return value",
                  )}
                {field("Expected output", format(p.examples[index][1]))}
                {r?.logs && field("Console", r.logs)}
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
