import React from "react";
import { readFileSync, readdirSync } from "node:fs";
import type {
  InterviewEvaluation,
  SuggestedQuestion,
} from "@/lib/interviewer-ai";

export function LocalReport() {
  const dir = "build/local-interview";
  let run: string | undefined;
  try {
    run = readdirSync(dir)
      .filter(
        (name) =>
          /^\d{13}$/.test(name) &&
          readdirSync(dir + "/" + name).includes("report.json"),
      )
      .sort()
      .pop();
  } catch {
    return <p>No completed local interview.</p>;
  }
  if (!run) return <p>No completed local interview.</p>;
  const load = (name: string) => readFileSync(dir + "/" + run + "/" + name);
  const data = JSON.parse(load("report.json").toString());
  if (data.synthetic !== true) throw Error("Expected synthetic session");
  const report: InterviewEvaluation = data.report;
  const scores = [
    ["Technical knowledge", report.technical_domain_knowledge],
    ["Project ownership", report.project_depth_ownership],
    ["Problem solving", report.problem_solving],
    ["Claim validation", report.claim_validation],
    ["Communication", report.communication],
  ] as const;
  return (
    <article
      style={{
        maxWidth: 850,
        margin: "auto",
        padding: 28,
        fontFamily: "system-ui",
        lineHeight: 1.6,
      }}
    >
      <div style={{ fontSize: 13, letterSpacing: 1 }}>
        ANTIFIRM · LOCAL TEST · SYNTHETIC PARTICIPANTS
      </div>
      <h1 style={{ fontSize: 28, fontWeight: 700 }}>
        Junior AI engineer intern
      </h1>
      <p>
        Résumé match {data.fit.fit_score}/100 ·{" "}
        {new Date(Number(run)).toISOString()}
      </p>
      {["interviewer", "candidate"].map((name) => (
        <div key={name} style={{ marginTop: 16 }}>
          <strong>
            {name === "interviewer"
              ? "AI interviewer · all prompts"
              : "Candidate · spoken project answer"}
          </strong>
          <audio
            controls
            preload="none"
            style={{ width: "100%" }}
            src={
              "data:audio/wav;base64," + load(name + ".wav").toString("base64")
            }
          />
        </div>
      ))}
      <details style={{ marginTop: 20 }}>
        <summary>Interview transcript · voice and scripted text</summary>
        <p style={{ whiteSpace: "pre-line" }}>{data.transcript}</p>
      </details>
      <h2 style={{ fontWeight: 600, fontSize: 20, marginTop: 22 }}>
        Private copilot suggestions
      </h2>
      {(data.suggestions as SuggestedQuestion[]).map((s, i) => (
        <p key={i} style={{ marginTop: 12 }}>
          {i + 1}. {s.question}
        </p>
      ))}
      <h2 style={{ fontWeight: 600, fontSize: 20, marginTop: 22 }}>
        Practice follow-up
      </h2>
      <p>{JSON.parse(data.practice).nextPrompt}</p>
      <h2 style={{ fontWeight: 600, fontSize: 20, marginTop: 22 }}>
        Interview scorecard
      </h2>
      {scores.map(([name, item]) => (
        <details
          key={name}
          style={{ borderTop: "1px solid #8886", padding: "12px 0" }}
        >
          <summary style={{ cursor: "pointer" }}>
            <strong>{name}</strong> ·{" "}
            {item.score === null ? "Unassessed" : item.score + "/100"}
          </summary>
          <p>{item.reasoning}</p>
          {item.evidence.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </details>
      ))}
      <details>
        <summary>Provider log</summary>
        <pre style={{ whiteSpace: "pre-wrap" }}>{data.events.join("\n")}</pre>
      </details>
    </article>
  );
}
