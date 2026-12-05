"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Check, Copy, Loader2 } from "lucide-react";
import { AuralLogo } from "@/components/ui/aural-logo";
import { Button } from "@/components/ui/button";

const meetOrigin = "http://localhost:3001";

export function HumanMeetRoom({ candidateId, guestSlug, roleTitle, startRoom = false }: {
  candidateId: string;
  guestSlug?: string;
  roleTitle?: string;
  startRoom?: boolean;
}) {
  const { resolvedTheme } = useTheme();
  const [slug, setSlug] = useState(guestSlug);
  const [title, setTitle] = useState(roleTitle || "Human interview");
  const [error, setError] = useState("");
  const [inviteState, setInviteState] = useState<"ready" | "copied" | "manual">("ready");
  const [attempt, setAttempt] = useState(0);
  const [stage, setStage] = useState<"lobby" | "connected" | "left">("lobby");
  const frame = useRef<HTMLIFrameElement>(null);
  const invitePath = "/human-interview/join/" + candidateId;
  const [completed, setCompleted] = useState(false);
  const [reportUrl, setReportUrl] = useState("");
  const [reportError, setReportError] = useState(false);
  useEffect(() => {
    if (!completed || guestSlug) return;
    const controller = new AbortController();
    setReportError(false);
    let timer: ReturnType<typeof setTimeout>;
    const poll = () => fetch("/api/interviewer/interview?action=saved-report", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
      body: JSON.stringify({ candidate_id: candidateId }),
    }).then(async res => {
      if (!res.ok) throw new Error();
      const result = await res.json();
      if (controller.signal.aborted) return;
      if (!result.report_url && result.state !== "needs_review") { timer = setTimeout(poll, 3000); return; }
      if (!result.report_url) throw new Error();
      setReportUrl(result.report_url);
    }).catch(() => { if (!controller.signal.aborted) setReportError(true); });
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [completed, candidateId, guestSlug, attempt]);

  const syncRoomTheme = useCallback(() => {
    if (resolvedTheme === "light" || resolvedTheme === "dark") {
      frame.current?.contentWindow?.postMessage(
        { type: "interview-theme", theme: resolvedTheme },
        meetOrigin,
      );
    }
  }, [resolvedTheme]);

  useEffect(syncRoomTheme, [syncRoomTheme]);

  useEffect(() => {
    if (guestSlug) return;
    const abort = new AbortController();
    setError("");
    fetch(startRoom ? "/api/interviewer/interview?action=start" : "/api/interviewer/interview?action=open-meet", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ candidate_id: candidateId }), signal: abort.signal,
    }).then(async res => {
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not open the interview.");
      setSlug(data.meet_room_slug);
      if (data.role_title) setTitle(data.role_title);
    }).catch(reason => { if (!abort.signal.aborted) setError(reason.message); });
    return () => abort.abort();
  }, [guestSlug, candidateId, attempt, startRoom]);

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== meetOrigin || event.source !== frame.current?.contentWindow ||
          event.data?.type !== "interview-room") return;
      const next = event.data.state;
      if (next === "completed") { setCompleted(true); setStage("left"); }
      if (next === "left" || next === "connected") setStage(next);
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(new URL(invitePath, location.origin).href);
      setInviteState("copied");
    } catch {
      setInviteState("manual");
    }
  }

  return <section aria-label="Human interview workspace" className="fixed inset-0 z-50 flex h-dvh flex-col bg-background text-foreground">
    <header className="flex min-h-16 shrink-0 items-center justify-between gap-3 border-b bg-card px-4 sm:px-7">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex items-center gap-1.5">
          <AuralLogo size={32} />
          <span className="hidden text-sm font-semibold tracking-wide sm:inline">COPILOT</span>
        </div>
        <div className="min-w-0 border-l pl-3">
          <h1 className="truncate text-sm font-semibold sm:text-base">{title}</h1>
          <p className="text-xs text-muted-foreground" aria-live="polite">
            {completed ? "Interview complete" : stage === "connected" ? "Interview in progress" : stage === "left" ? "Disconnected" : "Interview lobby"}
          </p>
        </div>
      </div>
      {reportUrl && <Button asChild><Link href={reportUrl}>Open saved report</Link></Button>}
      {reportError && <Button variant="outline" onClick={() => setAttempt(i => i + 1)}>Retry saving to dashboard</Button>}
      {!guestSlug && !completed && slug && stage !== "left" && <Button variant="outline" size="sm" onClick={copyInvite}>
        {inviteState === "copied" ? <Check /> : <Copy />}
        {inviteState === "copied" ? "Invite copied" : "Copy candidate invite"}
      </Button>}
    </header>
    {inviteState === "manual" && <label className="border-b p-3 text-sm">Candidate invite
      <input readOnly className="ml-2 rounded border p-1" value={new URL(invitePath, location.origin).href} onFocus={e=>e.target.select()} />
    </label>}
    {stage === "left" ? <div className="m-auto space-y-4 px-5 text-center">
      <h2 className="text-2xl font-semibold">{completed ? "Interview ended" : "You left the interview"}</h2>
      {completed && !guestSlug && !reportUrl && !reportError && <p>Preparing your report…</p>}
      <div className="flex justify-center gap-2">
        {!completed && <Button onClick={()=>setStage("lobby")}>Rejoin interview</Button>}
        {!guestSlug && <Button asChild variant="outline"><Link href="/interviews">Back to interviews</Link></Button>}
      </div>
    </div> : error ? <div role="alert" className="m-auto space-y-3 text-center">
      <p>{error}</p><Button onClick={()=>setAttempt(i=>i+1)}>Retry</Button>
    </div> : slug ? <iframe ref={frame} title="Interview room" className="min-h-0 w-full flex-1 border-0"
      onLoad={syncRoomTheme}
      src={meetOrigin + "/" + encodeURIComponent(slug) + "?interview=" + encodeURIComponent(candidateId)}
      {...(guestSlug ? { credentialless: "" } : {})}
      allow="camera; microphone; display-capture; fullscreen; autoplay; clipboard-write" allowFullScreen />
    : <div role="status" className="m-auto flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" />Opening interview…
    </div>}
  </section>;
}

