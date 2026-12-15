"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function SavedReportLink({ sourceId }: { sourceId: string }) {
  const [reportId, setReportId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setReportId(null);
    setStatus("");
    async function refresh() {
      try {
        const response = await fetch("/api/interviewer/interview?source_id=" + encodeURIComponent(sourceId), { signal: controller.signal, cache: "no-store" });
        if (!response.ok) return;
        const { report_id, state } = await response.json();
        if (controller.signal.aborted) return;
        setReportId(report_id);
        setStatus(state);
        if (report_id || !state || state === "unanswered" || state === "needs_review") return;
      } catch {
        if (controller.signal.aborted) return;
      }
      timer = setTimeout(refresh, 10000);
    }
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [sourceId]);
  return reportId ? <Button variant="outline" asChild>
    <Link href={`/human-interview/report/${reportId}`}>Open human interview report</Link>
  </Button> : status === "preparing" ? <p role="status">Transcript saved. Preparing your report…</p>
    : status === "unanswered" ? <p role="status">No candidate answers were recorded. This session is unscored.</p>
    : status === "needs_review" ? <p role="status">Transcript saved. The report needs manual review.</p> : null;
}
