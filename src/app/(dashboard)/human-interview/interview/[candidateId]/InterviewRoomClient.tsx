"use client";
import "../../workspace.css";
import { useEffect, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import type { IInterview } from "@/lib/interviewer-db";
import { apiClient, type CandidateFullData } from "@/lib/interviewer-client";
import { useMeeting } from "@/components/human-interview/MeetingProvider";
import MeetingPanel from "@/components/human-interview/MeetingPanel";
import CopilotPanel from "@/components/human-interview/CopilotPanel";
import ResumePanel from "@/components/human-interview/ResumePanel";
import MeetingControls from "@/components/human-interview/MeetingControls";
import { Link, Check } from "lucide-react";

interface TranscriptEntry { speaker: "interviewer" | "candidate"; text: string; time: string; questionNum?: number; startedAt?: number; }
interface SuggestedQuestion { question: string; reason: string; skill_tested: string; priority: number; question_type: string; }

interface Props {
  candidateId: string;
  prefetchedCandidate: CandidateFullData | null;
  prefetchedInterview: Pick<IInterview, "id" | "status" | "transcript"> | null;
}

export default function InterviewRoomClient({ candidateId, prefetchedCandidate, prefetchedInterview }: Props) {
  const router = useRouter();
  const {
    state: ms,
    joinRoom,
    leaveRoom,
    toggleMic,
    toggleCamera,
    transcript: liveTranscript,
    activeSpeaker,

  } = useMeeting();

  // Seed state directly from server-prefetched data — no loading flash
  const candidate = prefetchedCandidate;
  const [interview, setInterview] = useState<Pick<IInterview, "id" | "status"> | null>(prefetchedInterview);
  const [loading, setLoading] = useState(true);

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [sttActive, setSttActive] = useState(true);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>(() => {
    // Restore transcript from prefetched interview if available
    const tx = prefetchedInterview?.transcript ?? "";
    if (!tx) return [];
    const lines = tx.split("\n").filter(Boolean);
    let q = 0;
    return lines.map((l: string) => {
      if (l.startsWith("Interviewer:")) { q++; return { speaker: "interviewer" as const, text: l.replace("Interviewer:", "").trim(), time: "", questionNum: q }; }
      return { speaker: "candidate" as const, text: l.replace("Candidate:", "").trim(), time: "" };
    });
  });

  const interimText = "";
  const [questionCount, setQuestionCount] = useState(0);
  const [currentSpeaker, setCurrentSpeaker] = useState<"interviewer" | "candidate">("interviewer");
  const [suggestions, setSuggestions] = useState<SuggestedQuestion[]>([]);
  const [loadingSugg, setLoadingSugg] = useState(false);
  const [copilotCollapsed, setCopilotCollapsed] = useState(false);
  const [resumeCollapsed, setResumeCollapsed] = useState(false);
  const [copilotTab, setCopilotTab] = useState<"transcript" | "suggestions" | "chat">("transcript");
  const currentSection = "common_core";
  const [flagStatus, setFlagStatus] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [completing, setCompleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manualQ, setManualQ] = useState("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [suggestionError, setSuggestionError] = useState("");
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const mergedTranscript = [...transcript, ...liveTranscript].sort(
    (a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0)
  );

  // Keep meeting callbacks current without restarting WebRTC on provider state changes.
  const meeting = useRef({ joinRoom, leaveRoom });
  const requestSuggestions = useRef<() => void>(() => {});
  useEffect(() => {
    meeting.current = { joinRoom, leaveRoom };
    requestSuggestions.current = () => void triggerCopilot(mergedTranscript);
  });
  const suggestionRequest = useRef(0);
  const [selectedQuestion, setSelectedQuestion] = useState("");
  const candidateTurns = liveTranscript.filter(turn => turn.speaker === "candidate").length;
  const latestCandidate = mergedTranscript.filter(turn => turn.speaker === "candidate").pop();
  const precedingTurns = latestCandidate ? mergedTranscript.indexOf(latestCandidate) : -1;
  useEffect(() => {
    if (!interview?.id || !candidateTurns || completing) return;
    // An interviewer turn may finish transcribing just after the candidate's response.
    const timer = setTimeout(() => requestSuggestions.current(), 500);
    return () => clearTimeout(timer);
  }, [interview?.id, candidateTurns, precedingTurns, completing]);

  // ── Initialise room (only WebRTC + startInterview now — data already prefetched) ──
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        // startInterview ensures DB record exists; candidate data already in state
        const intData = await apiClient.startInterview(candidateId);
        if (!active) return;
        setInterview(previous => previous ?? intData);
        await meeting.current.joinRoom(candidateId, "Interviewer", "interviewer");
        if (active) setLoading(false);

      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    };
    void init();
    const connection = meeting.current;
    const requests = suggestionRequest;
    return () => {
      active = false;
      requests.current++;
      void connection.leaveRoom();
    };
  }, [candidateId]);

  useEffect(() => {
    if (loading) return;
    timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [loading]);

  useEffect(() => { transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [transcript, interimText]);


  const toggleSTT = () => setSttActive(active => !active);

  const triggerCopilot = async (entries: TranscriptEntry[]) => {
    if (!interview) return;
    const request = ++suggestionRequest.current;
    setLoadingSugg(true);
    setSuggestionError("");
    setCopilotTab("suggestions");
    const txt = entries.map((e) => e.speaker === "interviewer" ? `Interviewer: ${e.text}` : `Candidate: ${e.text}`).join("\n");
    const last = entries.filter((e) => e.speaker === "candidate").pop();
    try {
      const res = await apiClient.getSuggestions(interview.id, { current_section: currentSection, transcript: txt, latest_answer: last?.text });
      if (request !== suggestionRequest.current) return;
      const choices: SuggestedQuestion[] = (res as { suggestions: SuggestedQuestion[] }).suggestions;
      if (choices.length < 2) throw new Error("Too few suggestions");
      setSuggestions(choices);
      setSelectedQuestion(choices[0].question);
      setCopilotTab("suggestions");
    } catch {
      if (request === suggestionRequest.current) {
        setSuggestions([]);
        setSelectedQuestion("");
        setSuggestionError("Could not generate follow-ups for this answer. Retry from the follow-ups panel.");
      }
    }
    if (request === suggestionRequest.current) setLoadingSugg(false);
  };

  const handleSendManualQ = () => {
    const text = manualQ.trim(); if (!text) return;
    const entry: TranscriptEntry = { speaker: "interviewer", text, startedAt: Date.now(), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), questionNum: questionCount + 1 };
    setTranscript((prev) => [...prev, entry]); setQuestionCount((q) => q + 1); setManualQ("");
    if (interview?.id) apiClient.publishEvent(interview.id, "transcript_segment", { speaker: "interviewer", text }).catch(console.error);
  };

  const handleFlag = async (reason: string) => {
    if (!interview) return;
    const lastCand = [...mergedTranscript].reverse().find((e) => e.speaker === "candidate");
    const lastQ = [...mergedTranscript].reverse().find((e) => e.speaker === "interviewer");
    if (!lastCand) { setFlagStatus("No candidate answer to flag"); return; }
    try {
      await apiClient.publishEvent(interview.id, "interviewer_flag", { question: lastQ?.text || "General", reason, timestamp: new Date().toLocaleTimeString(), transcript_snapshot: lastCand.text });
      setFlagStatus("Flagged!"); setTimeout(() => setFlagStatus(""), 3000);
    } catch { setFlagStatus("Failed to flag"); }
  };

  const handleComplete = async () => {
    if (!interview) return; setCompleting(true);
    const txt = mergedTranscript.map((e) => e.speaker === "interviewer" ? `Interviewer: ${e.text}` : `Candidate: ${e.text}`).join("\n");
    if (!mergedTranscript.some(turn => turn.speaker === "candidate")) { setCompleting(false); alert("Wait for a candidate answer to appear before ending the interview."); return; }
    try { await apiClient.completeInterview(interview.id, { transcript: txt }); await leaveRoom(); router.push(`/human-interview/report/${interview.id}`); }
    catch (err) { console.error(err); alert("Failed to complete interview."); }
    setCompleting(false);
  };

  const fmt = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const candidateName = candidate?.candidate?.name || "Candidate";
  const interviewTitle = `${candidate?.role?.title || "Software Engineer"} Interview`;

  if (loading) return (
    <div className="ir-loading"><div className="spinner" style={{ width: 48, height: 48 }} /><div className="ir-loading-text">Connecting to room...</div></div>
  );

  return (
    <div className="interview-workspace">
      <div className="ws-header">
        <div className="ws-header-left">
          <div className="ws-header-dot" />
          <div className="ws-header-title">{interviewTitle}</div>
          <div className="ws-header-candidate">{candidateName}</div>
          <button
            onClick={async () => {
              try {
                const { invite } = await apiClient.getLegacyInvite(candidateId);
                await navigator.clipboard.writeText(`${window.location.origin}/human-interview/join/${candidateId}#invite=${invite}`);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch { setCopied(false); }
            }}
            style={{ background: copied ? "hsl(var(--royal-icon) / 0.2)" : "hsl(var(--foreground) / 0.1)", border: `1px solid ${copied ? "hsl(var(--royal-icon) / 0.4)" : "hsl(var(--foreground) / 0.1)"}`, color: copied ? "hsl(var(--link))" : "hsl(var(--foreground))", padding: "4px 10px", borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: "pointer", marginLeft: 12, transition: "all 0.2s", display: "flex", alignItems: "center", gap: 6 }}
          >
            {copied ? <><Check size={13} />Copied</> : <><Link size={13} />Share Invite</>}
          </button>
        </div>
        <div className="ws-header-right">
          <span className="ws-header-timer">{fmt(elapsed)}</span>
          {isScreenSharing && <span className="ir-status-pill"><span className="ir-status-dot recording" />SHARING</span>}
          <span className="ir-status-pill"><span className={`ir-status-dot ${sttActive ? "" : "inactive"}`} />{sttActive ? "listening" : "STT off"}</span>
        </div>
      </div>

      {suggestionError && <p role="alert">{suggestionError}</p>}
      {selectedQuestion && <div role="status" style={{ padding: "12px 20px", background: "hsl(var(--accent))", color: "white" }}>Next question · {selectedQuestion}</div>}
      <div className="ws-body" style={{ width: "100%" }}>
        <ResumePanel data={candidate} collapsed={resumeCollapsed} onToggleCollapse={() => setResumeCollapsed((c) => !c)} />
        <MeetingPanel transcribe={sttActive} />
        <CopilotPanel
          collapsed={copilotCollapsed} onToggleCollapse={() => setCopilotCollapsed((c) => !c)}
          sttActive={sttActive} suggestions={suggestions} loadingSuggestions={loadingSugg}
          selectedQuestion={selectedQuestion} onUseSuggestion={setSelectedQuestion}
          onTriggerCopilot={() => triggerCopilot(mergedTranscript)}
          transcript={mergedTranscript} interimText={interimText} activeSpeaker={activeSpeaker} candidateName={candidateName}
          transcriptEndRef={transcriptEndRef} activeTab={copilotTab} onTabChange={setCopilotTab}
        />
      </div>

      <div className="ws-controls">
        <MeetingControls
          micOn={!ms.isMuted} cameraOn={ms.isCameraOn} isScreenSharing={isScreenSharing}
          sttActive={sttActive} currentSpeaker={currentSpeaker} completing={completing}
          onToggleMic={toggleMic} onToggleCamera={toggleCamera}
          onToggleScreenShare={() => setIsScreenSharing((s) => !s)} onToggleSTT={toggleSTT}
          onToggleSpeaker={() => setCurrentSpeaker((s) => s === "interviewer" ? "candidate" : "interviewer")}
          onComplete={handleComplete} onTriggerCopilot={() => triggerCopilot(mergedTranscript)}
          manualQuestion={manualQ} onManualQuestionChange={setManualQ} onSendManualQuestion={handleSendManualQ}
          onFlag={handleFlag} flagStatus={flagStatus}
        />
      </div>
    </div>
  );
}
