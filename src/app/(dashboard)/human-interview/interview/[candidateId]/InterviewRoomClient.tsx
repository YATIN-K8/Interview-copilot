"use client";
import "../../workspace.css";
import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { apiClient } from "@/lib/interviewer-client";
import { useMeeting } from "@/components/human-interview/MeetingProvider";
import MeetingPanel from "@/components/human-interview/MeetingPanel";
import CopilotPanel from "@/components/human-interview/CopilotPanel";
import ResumePanel from "@/components/human-interview/ResumePanel";
import MeetingControls from "@/components/human-interview/MeetingControls";
import { Link, Check } from "lucide-react";

interface TranscriptEntry { speaker: "interviewer" | "candidate"; text: string; time: string; questionNum?: number; }
interface SuggestedQuestion { question: string; reason: string; skill_tested: string; priority: number; question_type: string; }

interface Props {
  candidateId: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prefetchedCandidate: any | null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prefetchedInterview: any | null;
}

export default function InterviewRoomClient({ candidateId, prefetchedCandidate, prefetchedInterview }: Props) {
  const router = useRouter();
  const { state: ms, joinRoom, leaveRoom, toggleMic, toggleCamera } = useMeeting();

  // Seed state directly from server-prefetched data — no loading flash
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [candidate] = useState<any | null>(prefetchedCandidate);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [interview, setInterview] = useState<any | null>(prefetchedInterview);
  const [loading, setLoading] = useState(true);

  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [sttActive, setSttActive] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>(() => {
    // Restore transcript from prefetched interview if available
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tx = (prefetchedInterview as any)?.transcript as string ?? "";
    if (!tx) return [];
    const lines = tx.split("\n").filter(Boolean);
    let q = 0;
    return lines.map((l: string) => {
      if (l.startsWith("Interviewer:")) { q++; return { speaker: "interviewer" as const, text: l.replace("Interviewer:", "").trim(), time: "", questionNum: q }; }
      return { speaker: "candidate" as const, text: l.replace("Candidate:", "").trim(), time: "" };
    });
  });
  const [interimText, setInterimText] = useState("");
  const [questionCount, setQuestionCount] = useState(0);
  const [currentSpeaker, setCurrentSpeaker] = useState<"interviewer" | "candidate">("interviewer");
  const [suggestions, setSuggestions] = useState<SuggestedQuestion[]>([]);
  const [loadingSugg, setLoadingSugg] = useState(false);
  const [copilotCollapsed, setCopilotCollapsed] = useState(false);
  const [resumeCollapsed, setResumeCollapsed] = useState(false);
  const [copilotTab, setCopilotTab] = useState<"transcript" | "suggestions" | "chat">("transcript");
  const [currentSection] = useState("common_core");
  const [flagReason, setFlagReason] = useState("suspected_assistance");
  const [flagStatus, setFlagStatus] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const [completing, setCompleting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manualQ, setManualQ] = useState("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // ── Initialise room (only WebRTC + startInterview now — data already prefetched) ──
  useEffect(() => {
    const init = async () => {
      try {
        // startInterview ensures DB record exists; candidate data already in state
        const intData = await apiClient.startInterview(candidateId);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if (!interview) setInterview(intData as any);
        await joinRoom(candidateId, "Interviewer", "interviewer");
        setLoading(false);

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if ((intData as any)?.id) {
          setLoadingSugg(true);
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          apiClient.getSuggestions((intData as any).id, {
            current_section: "common_core",
            transcript: "",
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          }).then((res: any) => {
            setSuggestions((res?.suggestions as SuggestedQuestion[]) ?? []);
          }).catch(() => {}).finally(() => setLoadingSugg(false));
        }
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidateId]);

  useEffect(() => {
    if (loading) return;
    timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => { leaveRoom(); if (timerRef.current) clearInterval(timerRef.current); stopSTT(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading]);

  useEffect(() => { transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [transcript, interimText]);

  const startSTT = useCallback(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { alert("Speech recognition not supported. Use Chrome or Edge."); return; }
    const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = "en-US";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onresult = (event: any) => {
      let interim = "", final = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) final += event.results[i][0].transcript;
        else interim += event.results[i][0].transcript;
      }
      if (final.trim()) {
        const entry: TranscriptEntry = { speaker: currentSpeaker, text: final.trim(), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), questionNum: currentSpeaker === "interviewer" ? questionCount + 1 : undefined };
        setTranscript((prev) => [...prev, entry]);
        if (currentSpeaker === "interviewer") setQuestionCount((q) => q + 1);
        setInterimText("");
        if (interview?.id) apiClient.publishEvent(interview.id, "transcript_segment", { speaker: currentSpeaker, text: final.trim() }).catch(console.error);
        if (currentSpeaker === "candidate") triggerCopilot([...transcript, entry]);
      }
      if (interim) setInterimText(interim);
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    r.onerror = (e: any) => { if (e.error !== "no-speech") setSttActive(false); };
    r.onend = () => { if (sttActive) { try { r.start(); } catch { } } };
    r.start(); recognitionRef.current = r; setSttActive(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSpeaker, questionCount, transcript, sttActive, interview]);

  const stopSTT = () => { recognitionRef.current?.stop(); recognitionRef.current = null; setSttActive(false); setInterimText(""); };
  const toggleSTT = () => { if (sttActive) stopSTT(); else startSTT(); };

  const triggerCopilot = async (entries: TranscriptEntry[]) => {
    if (!interview) return;
    setLoadingSugg(true);
    const txt = entries.map((e) => e.speaker === "interviewer" ? `Interviewer: ${e.text}` : `Candidate: ${e.text}`).join("\n");
    const last = entries.filter((e) => e.speaker === "candidate").pop();
    try {
      const res = await apiClient.getSuggestions(interview.id, { current_section: currentSection, transcript: txt, latest_answer: last?.text });
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setSuggestions((res as any).suggestions as SuggestedQuestion[] || []);
    } catch (e) { console.error(e); }
    setLoadingSugg(false);
  };

  const handleSendManualQ = () => {
    const text = manualQ.trim(); if (!text) return;
    const entry: TranscriptEntry = { speaker: "interviewer", text, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), questionNum: questionCount + 1 };
    setTranscript((prev) => [...prev, entry]); setQuestionCount((q) => q + 1); setManualQ("");
    if (interview?.id) apiClient.publishEvent(interview.id, "transcript_segment", { speaker: "interviewer", text }).catch(console.error);
  };

  const handleFlag = async () => {
    if (!interview) return;
    const lastCand = [...transcript].reverse().find((e) => e.speaker === "candidate");
    const lastQ = [...transcript].reverse().find((e) => e.speaker === "interviewer");
    if (!lastCand) { setFlagStatus("No candidate answer to flag"); return; }
    try {
      await apiClient.publishEvent(interview.id, "interviewer_flag", { question: lastQ?.text || "General", reason: flagReason, timestamp: new Date().toLocaleTimeString(), transcript_snapshot: lastCand.text });
      setFlagStatus("Flagged!"); setTimeout(() => setFlagStatus(""), 3000);
    } catch { setFlagStatus("Failed to flag"); }
  };

  const handleComplete = async () => {
    if (!interview) return; setCompleting(true);
    let txt = transcript.map((e) => e.speaker === "interviewer" ? `Interviewer: ${e.text}` : `Candidate: ${e.text}`).join("\n");
    if (!txt.trim()) txt = "No conversation transcript recorded.";
    try { stopSTT(); await apiClient.completeInterview(interview.id, { transcript: txt }); await leaveRoom(); router.push(`/human-interview/projects`); }
    catch (err) { console.error(err); alert("Failed to complete interview."); }
    setCompleting(false);
  };

  const fmt = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const candidateName = (candidate as any)?.candidate as { name?: string } | undefined;
  const cName = candidateName?.name || "Candidate";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const interviewTitle = `${((candidate as any)?.role as { title?: string } | undefined)?.title || "Software Engineer"} Interview`;

  if (loading) return (
    <div className="ir-loading"><div className="spinner" style={{ width: 48, height: 48 }} /><div className="ir-loading-text">Connecting to room...</div></div>
  );

  return (
    <div className="interview-workspace">
      <div className="ws-header">
        <div className="ws-header-left">
          <div className="ws-header-dot" />
          <div className="ws-header-title">{interviewTitle}</div>
          <div className="ws-header-candidate">{cName}</div>
          <button
            onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/human-interview/join/${candidateId}`); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
            style={{ background: copied ? "rgba(160,154,247,0.2)" : "rgba(255,255,255,0.1)", border: `1px solid ${copied ? "rgba(160,154,247,0.4)" : "rgba(255,255,255,0.1)"}`, color: copied ? "#A09AF7" : "#e2e8f0", padding: "4px 10px", borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: "pointer", marginLeft: 12, transition: "all 0.2s", display: "flex", alignItems: "center", gap: 6 }}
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

      <div className="ws-body" style={{ width: "100%" }}>
        <ResumePanel data={candidate} collapsed={resumeCollapsed} onToggleCollapse={() => setResumeCollapsed((c) => !c)} />
        <MeetingPanel />
        <CopilotPanel
          collapsed={copilotCollapsed} onToggleCollapse={() => setCopilotCollapsed((c) => !c)}
          sttActive={sttActive} suggestions={suggestions} loadingSuggestions={loadingSugg}
          onUseSuggestion={(text) => { const e: TranscriptEntry = { speaker: "interviewer", text, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }), questionNum: questionCount + 1 }; setTranscript((p) => [...p, e]); setQuestionCount((q) => q + 1); if (interview?.id) apiClient.publishEvent(interview.id, "transcript_segment", { speaker: "interviewer", text }).catch(console.error); }}
          onTriggerCopilot={() => triggerCopilot(transcript)} onToggleSpeaker={() => setCurrentSpeaker((s) => s === "interviewer" ? "candidate" : "interviewer")}
          transcript={transcript} interimText={interimText} currentSpeaker={currentSpeaker} candidateName={cName}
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
          onComplete={handleComplete} onTriggerCopilot={() => triggerCopilot(transcript)}
          manualQuestion={manualQ} onManualQuestionChange={setManualQ} onSendManualQuestion={handleSendManualQ}
          flagReason={flagReason} onFlagReasonChange={setFlagReason} onFlag={handleFlag} flagStatus={flagStatus}
        />
      </div>
    </div>
  );
}
