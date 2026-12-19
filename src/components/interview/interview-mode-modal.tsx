"use client";

import { HumanRoomLaunchError, prepareHumanRoom } from "@/lib/prepare-human-room";
import { useServiceWarm } from "@/hooks/use-service-warm";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc/client";
import { cn } from "@/lib/utils";
import {
  BrainCircuit,
  Users,
  Zap,
  Sparkles,
  ArrowRight,
  X,
  Mic,
  Video,
  Copy,
  Check,
  ExternalLink,
  Loader2,
  AlertCircle,
} from "lucide-react";

interface InterviewModeModalProps {
  open: boolean;
  startWithAI?: boolean;
  onClose: () => void;
  interviewId: string;
  interviewTitle?: string;
  interviewType?: string | null;
  publicSlug?: string | null;
  voiceEnabled: boolean;
  chatEnabled: boolean;
  hasQuestions: boolean;
}

type Mode = "ai" | "human" | null;
type Step = "select" | "ai-ready" | "human-launching" | "error";

export function InterviewModeModal({
  open, startWithAI,
  onClose,
  interviewId,
  interviewTitle, interviewType,
  publicSlug, voiceEnabled, chatEnabled, hasQuestions,
}: InterviewModeModalProps) {
  const router = useRouter();
  const [selected, setSelected] = useState<Mode>(null);
  const [step, setStep] = useState<Step>("select");
  useServiceWarm("meet", open && selected === "human" && step === "select");
  const [copied, setCopied] = useState(false);
  const [candidateLink, setCandidateLink] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [roomEnded, setRoomEnded] = useState(false);
  const [failedMode, setFailedMode] = useState<Mode>(null);

  // Reset on open
  useEffect(() => {
    if (open) {
      setSelected(startWithAI ? "ai" : null);
      setStep("select");
      setCopied(false);
      setErrorMsg("");
      setRoomEnded(false);
      setFailedMode(null);
    }
  }, [open, startWithAI]);

  // ── AI Mode: show share-link panel ──────────────────────────────────────────
  const invite = trpc.candidate.create.useMutation();
  const createQuestion = trpc.question.create.useMutation();
  const update = trpc.interview.update.useMutation();
  const duplicate = trpc.interview.duplicate.useMutation();
  const utils = trpc.useUtils();
  const [preparing, setPreparing] = useState(false);
  const handleLaunchAI = async () => {
    if (preparing) return;
    setRoomEnded(false);
    setErrorMsg("");
    setCopied(false);
    setPreparing(true);
    try {
      if (!hasQuestions) {
        await createQuestion.mutateAsync({
          interviewId, type: "OPEN_ENDED",
          text: `What experience has best prepared you for ${interviewTitle || "this role"}, and what was your personal contribution?`,
        });
        void utils.interview.getById.invalidate({ id: interviewId });
      }
      if (!voiceEnabled && !chatEnabled) {
        await update.mutateAsync({ id: interviewId, voiceEnabled: true, chatEnabled: false });
        void utils.interview.getById.invalidate({ id: interviewId });
      }
      let path = publicSlug ? `/i/${publicSlug}` : "";
      if (!path) {
        const candidate = await invite.mutateAsync({ interviewId, name: "Candidate" });
        path = `/i/invite/${candidate.inviteToken}`;
      }
      if (interviewType !== "AI INTERVIEW") {
        await update.mutateAsync({ id: interviewId, interviewType: "AI INTERVIEW" });
      }
      void utils.interview.getById.invalidate({ id: interviewId });
      void utils.interview.list.invalidate();
      setCandidateLink(window.location.origin + path);
      setStep("ai-ready");
    } catch (error) {
      setFailedMode("ai");
      setErrorMsg(error instanceof Error ? error.message : "Could not start the interview.");
      setStep("error");
    } finally {
      setPreparing(false);
    }
  };

  // ── Human Mode: call quick-launch, navigate to InterviewRoom ────────────────
  const handleLaunchHuman = async () => {
    setRoomEnded(false);
    setErrorMsg("");
    setStep("human-launching");
    try {
      const room = await prepareHumanRoom(interviewId);
      await update.mutateAsync({ id: interviewId, interviewType: "HUMAN INTERVIEW" });
      void utils.interview.getById.invalidate({ id: interviewId });
      void utils.interview.list.invalidate();
      router.push(room.interviewer_url);
      onClose();
    } catch (err) {
      console.error("Quick-launch failed:", err);
      setFailedMode("human");
      setRoomEnded(err instanceof HumanRoomLaunchError && err.code === "MEET_INTERVIEW_ENDED");
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to launch the integrated Interview Room."
      );
      setStep("error");
    }
  };

  const handleDuplicateForHuman = async () => {
    try {
      const copy = await duplicate.mutateAsync({ id: interviewId });
      void utils.interview.getById.invalidate({ id: interviewId });
      void utils.interview.list.invalidate();
      router.push(`/interviews/${copy.id}/edit?launch=choose`);
      onClose();
    } catch {
      setErrorMsg("Could not duplicate the interview. Try again from the interview list.");
    }
  };

  const handleLaunch = async () => {
    if (selected === "ai") await handleLaunchAI();
    else if (selected === "human") await handleLaunchHuman();
  };

  const copyLink = async () => {
    setCopied(false);
    setErrorMsg("");
    try {
      await navigator.clipboard.writeText(candidateLink);
    } catch {
      setErrorMsg("Couldn't copy the link. Check clipboard permissions.");
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.7)", backdropFilter: "blur(6px)" }}
    >
      <div
        className="relative w-full max-w-2xl rounded-2xl border border-border bg-background shadow-2xl overflow-hidden"
        style={{
          background:
            "linear-gradient(135deg, hsl(var(--background)) 0%, hsl(var(--muted)/0.4) 100%)",
        }}
      >
        {/* Accent bar */}
        <div
          className="h-1 w-full"
          style={{
            background:
              "linear-gradient(90deg, hsl(var(--primary)), hsl(262 83% 58%), hsl(300 70% 60%))",
          }}
        />

        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="p-8">

          {/* ══════════════════════════════════════════════════════ */}
          {/* STEP 1 — Mode Selection                               */}
          {/* ══════════════════════════════════════════════════════ */}
          {step === "select" && (
            <>
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <Sparkles className="h-4 w-4 text-primary" />
                <span>Ready to start</span>
              </div>
              <h2 className="text-2xl font-bold mb-1">
                {interviewTitle ?? "Interview"}
              </h2>
              <p className="text-muted-foreground text-sm mb-8">
                Choose how you want to run this interview session.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
                {/* AI Interview card */}
                <ModeCard
                  id="mode-ai-interview"
                  selected={selected === "ai"}
                  onClick={() => setSelected("ai")}
                  icon={<BrainCircuit className="h-6 w-6" />}
                  title="AI Interview"
                  badge={<><Zap className="h-3 w-3" /> Automated</>}
                  badgeClass="bg-primary/10 text-primary border-primary/20"
                  description="Fully automated — AI asks questions, listens, and evaluates the candidate. No human interviewer needed."
                  pills={[
                    { icon: <Mic className="h-3 w-3" />, label: "Voice" },
                    { icon: <BrainCircuit className="h-3 w-3" />, label: "AI Scoring" },
                  ]}
                />

                {/* Human Interview card */}
                <ModeCard
                  id="mode-human-interview"
                  selected={selected === "human"}
                  onClick={() => setSelected("human")}
                  icon={<Users className="h-6 w-6" />}
                  title="Human Interview"
                  badge={<><Sparkles className="h-3 w-3" /> AI Insights</>}
                  badgeClass="bg-selected text-link border-indicator/40"
                  description="Lead the video interview. As the candidate answers, suggested follow-up questions appear privately in your room."
                  pills={[
                    { icon: <Video className="h-3 w-3" />, label: "Live Video" },
                    { icon: <BrainCircuit className="h-3 w-3" />, label: "AI Copilot" },
                    { icon: <Sparkles className="h-3 w-3" />, label: "Auto Scoring" },
                  ]}
                />
              </div>

              <div className="flex items-center justify-between">
                <p className="text-xs text-muted-foreground">
                  {selected === null
                    ? "Select a mode to continue"
                    : selected === "ai"
                    ? "The candidate will receive a session link to join."
                    : "You'll enter the live workspace. Share the invite link with the candidate."}
                </p>
                <Button
                  id="mode-launch-btn"
                  disabled={!selected || preparing}
                  onClick={handleLaunch}
                  className="gap-2 min-w-[120px]"
                >
                  {preparing ? "Creating link…" : "Launch"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </>
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* STEP 2a — AI Mode: share link panel                   */}
          {/* ══════════════════════════════════════════════════════ */}
          {step === "ai-ready" && (
            <>
              <div className="mb-2 flex items-center gap-2 text-sm font-medium text-muted-foreground">
                <BrainCircuit className="h-4 w-4 text-primary" />
                <span>AI Interview — Ready</span>
              </div>
              <h2 className="text-2xl font-bold mb-1">Share with Candidate</h2>
              <p className="text-muted-foreground text-sm mb-8">
                Send this link to your candidate. The AI will conduct the full interview.
              </p>

              {errorMsg && <p role="alert" className="mb-2 text-sm text-destructive">{errorMsg}</p>}
              {/* Link box */}
              <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/40 p-3 mb-6">
                <span className="flex-1 truncate select-all text-sm font-mono text-muted-foreground">
                  {candidateLink}
                </span>
                <button
                  data-tour="copy-candidate-link" onClick={copyLink}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                    copied
                      ? "bg-green-500/10 text-green-500"
                      : "bg-primary/10 text-primary hover:bg-primary/20"
                  )}
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copied!" : "Copy"}
                </button>
              </div>

              <div className="flex gap-3">
                <Button variant="outline" className="flex-1" onClick={() => setStep("select")}>
                  ← Back
                </Button>
                <Button data-tour="open-candidate"
                  className="flex-1 gap-2"
                  onClick={() => {
                    window.open(candidateLink, "_blank");
                    onClose();
                  }}
                >
                  <ExternalLink className="h-4 w-4" />
                  Open candidate interview
                </Button>
              </div>
            </>
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* STEP 2b — Human Mode: launching spinner               */}
          {/* ══════════════════════════════════════════════════════ */}
          {step === "human-launching" && (
            <div className="flex flex-col items-center justify-center py-12 gap-6">
              <div
                className="flex h-16 w-16 items-center justify-center rounded-2xl"
                style={{
                  background:
                    "linear-gradient(135deg, hsl(var(--primary)), hsl(262 83% 58%))",
                }}
              >
                <Video className="h-8 w-8 text-white" />
              </div>
              <div className="text-center">
                <h2 className="text-xl font-bold mb-2">Setting up workspace…</h2>
                <p className="text-sm text-muted-foreground">
                  After inactivity, the room can take a few minutes to start. It will open automatically.
                </p>
              </div>
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          )}

          {/* ══════════════════════════════════════════════════════ */}
          {/* STEP 3 — Error                                        */}
          {/* ══════════════════════════════════════════════════════ */}
          {step === "error" && (
            <>
              <div className="flex flex-col items-center justify-center py-8 gap-4 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10">
                  <AlertCircle className="h-7 w-7 text-destructive" />
                </div>
                <div>
                  <h2 className="text-xl font-bold mb-2 text-destructive">Launch Failed</h2>
                  <p className="text-sm text-muted-foreground max-w-sm">{errorMsg}</p>
                </div>
              </div>
              <div className="flex gap-3 mt-4">
                <Button variant="outline" className="flex-1" onClick={() => setStep("select")}>
                  ← Back
                </Button>
                <Button className="flex-1" disabled={duplicate.isLoading || preparing}
                  onClick={failedMode === "ai" ? handleLaunchAI : roomEnded ? handleDuplicateForHuman : handleLaunchHuman}>
                  {duplicate.isLoading ? "Duplicating…" : failedMode === "human" && roomEnded ? "Duplicate interview" : "Retry"}
                </Button>
              </div>
            </>
          )}

        </div>
      </div>
    </div>
  );
}

/* ── Reusable Mode Card ──────────────────────────────────────────────────────── */
function ModeCard({
  id,
  selected,
  onClick,
  icon,
  title,
  badge,
  badgeClass,
  description,
  pills,
}: {
  id: string;
  selected: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  title: string;
  badge: React.ReactNode;
  badgeClass: string;
  description: string;
  pills: { icon: React.ReactNode; label: string }[];
}) {
  return (
    <button
      id={id}
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex flex-col items-start gap-4 rounded-xl border-2 p-5 text-left transition-all duration-200",
        selected
          ? "border-primary bg-primary/5 shadow-md shadow-primary/10"
          : "border-border hover:border-primary/40 hover:bg-muted/40"
      )}
    >
      {selected && (
        <div className="absolute top-3 right-3 h-5 w-5 rounded-full bg-primary flex items-center justify-center">
          <div className="h-2 w-2 rounded-full bg-primary-foreground" />
        </div>
      )}
      <div
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-xl transition-colors",
          selected
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground group-hover:bg-primary/10 group-hover:text-link"
        )}
      >
        {icon}
      </div>
      <div>
        <div className="font-semibold text-base mb-1 flex items-center gap-2 flex-wrap">
          {title}
          <span
            className={cn(
              "inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border",
              badgeClass
            )}
          >
            {badge}
          </span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
      </div>
      <div className="flex flex-wrap gap-2 mt-auto pt-2">
        {pills.map(({ icon: pIcon, label }) => (
          <span
            key={label}
            className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-md bg-muted text-muted-foreground"
          >
            {pIcon}
            {label}
          </span>
        ))}
      </div>
    </button>
  );
}
