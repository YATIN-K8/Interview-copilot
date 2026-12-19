"use client";

import { practiceRemaining } from "@/lib/ai/allowances";
import { useState, useRef, useEffect } from "react";
import { clsx } from "clsx";
import { PanelRight, X, Clock } from "lucide-react";
import { Link } from "@/training/navigation";
import { VoicePractice } from "./VoicePractice";
import { MessageBubble } from "./MessageBubble";
import { ChatInput } from "./ChatInput";
import { VoiceOrb } from "@/components/voice/VoiceOrb";
import { InterviewBrand } from "@/components/ui/antifirm-logo";
import { Button } from "@/components/ui/button";
import { EndSessionModal } from "./EndSessionModal";
import { transcribeAudio, synthesizeAudio } from "@/training/lib/interaction";
import { useRouter } from "@/training/navigation";
import type { SessionMessageDTO, SendMessageResponse } from "@/training/types/session";

export interface SessionData {
  createdAt:string;
  allowanceMinutes:number;
  id: string;
  category: string;
  difficulty: string;
  totalQuestions: number;
  completedAt: string | null;
  score: number | null;
  feedbackMode: string;
  timerEnabled: boolean;
  inputModality: string;
  language: string;
}

interface ChatContainerProps {
  initialSession: SessionData;
  initialMessages: SessionMessageDTO[];
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function ChatContainer(props:ChatContainerProps) {
 const {initialSession:s, initialMessages:messages}=props;
 const [voiceMessages,setVoiceMessages]=useState(messages);
 const [voice,setVoice]=useState(s.inputModality==="voice" || messages.at(-1)?.messageType==="follow_up");
 if(voice && s.language==="en" && s.category!=="coding") return <VoicePractice session={s} messages={voiceMessages}/>;
 return <TextPractice {...props} onVoice={(updated)=>{setVoiceMessages(updated);setVoice(true)}}/>;
}
function TextPractice({initialSession,initialMessages,onVoice}: ChatContainerProps & {onVoice:(updated:SessionMessageDTO[])=>void}) {
  const router = useRouter();
  const [messages, setMessages] = useState<SessionMessageDTO[]>(initialMessages);
  const [isLoading, setIsLoading] = useState(false);
  const [isComplete, setIsComplete] = useState(!!initialSession.completedAt);
  const [finalScore, setFinalScore] = useState<number | null>(initialSession.score);
  const [error, setError] = useState<string | null>(null);
  const [lastAttempt, setLastAttempt] = useState<{
    content: string;
    isClarification: boolean;
    code?: string;
  } | null>(null);
  const [elapsed, setElapsed] = useState(() => Math.max(0,practiceRemaining(initialSession.createdAt,initialSession.allowanceMinutes)));
  const expired = useRef(false);
  const [questionElapsed, setQuestionElapsed] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Modal & Exit state
  const [isEndModalOpen, setIsEndModalOpen] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  // Phase 2: voice state
  const [inputModality, setInputModality] = useState<"text" | "voice">(
    initialSession.inputModality === "voice" ? "voice" : "text",
  );

  const [pendingTranscript, setPendingTranscript] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioUrls, setAudioUrls] = useState<Map<string, string>>(new Map());
  const [ttsSpeed, setTtsSpeed] = useState<number>(1);
  const [lastEvalId, setLastEvalId] = useState<string | null>(null);
  const [chainPlayId, setChainPlayId] = useState<string | null>(null);

  const audioObjects = useRef(new Set<string>());
  useEffect(() => {
    const urls = audioObjects.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const currentQuestion = messages.filter((m) => m.messageType === "question").length;
  const progress = Math.round((currentQuestion / initialSession.totalQuestions) * 100);

  useEffect(() => {
    if (isComplete) return;
    const interval = setInterval(() => {
      setElapsed(Math.max(0,practiceRemaining(initialSession.createdAt,initialSession.allowanceMinutes)));
      setQuestionElapsed((s) => s + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isComplete,initialSession.createdAt,initialSession.allowanceMinutes]);

  // Reset question timer when currentQuestion changes
  useEffect(() => {
    setQuestionElapsed(0);
  }, [currentQuestion]);

  const hasTime = elapsed > 0;
  // Prevent accidental exit
  useEffect(() => {
    if (isComplete || !hasTime) return;

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isComplete, hasTime]);

  const [panel, setPanel] = useState<boolean | null>(null);
  const [recording, setRecording] = useState(false);
  const [playing, setPlaying] = useState(false);
  const question = messages.findLast((m) => m.messageType === "question");
  const state = recording ? "listening" : playing ? "speaking" : isLoading ? "thinking" : "idle";
  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading, panel, audioUrls]);

  const handleFinish = async () => {
    setIsFinishing(true);
    try {
      const res = await fetch(`/api/training/sessions/${initialSession.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "finish" }),
      });
      if (res.ok) {
        setIsComplete(true);
        router.push(`/training/session/${initialSession.id}/results`);
      } else setError(!elapsed ? "Time is up. No graded answers were saved." : "Answer a question before finishing.");
    } catch {
      setError("Could not finish the session.");
    } finally {
      setIsFinishing(false);
      setIsEndModalOpen(false);
    }
  };

  useEffect(() => {
    if (elapsed || expired.current || isLoading || isFinishing || isComplete) return;
    expired.current = true;
    void handleFinish();
  });
  const handleDiscard = async () => {
    setIsFinishing(true);
    try {
      const res = await fetch(`/api/training/sessions/${initialSession.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        router.push("/training/dashboard");
      } else setError("Could not discard session");
    } catch {
      setError("Could not discard session");
    } finally {
      setIsFinishing(false);
      setIsEndModalOpen(false);
    }
  };

  const handleSend = async (content: string, isClarification = false, code?: string) => {
    setError(null);
    setLastAttempt({ content, isClarification, code });
    setIsLoading(true);

    const optimisticMsg: SessionMessageDTO = {
      id: `temp-${Date.now()}`,
      role: "candidate",
      content,
      codeContent: code ?? null,
      messageType: isClarification ? "clarification" : "message",
      questionIndex: currentQuestion,
      score: null,
      criteria: null,
      feedback: null,
      modelAnswer: null,
      createdAt: new Date().toISOString(),
      bookmarkId: null,
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const res = await fetch(`/api/training/sessions/${initialSession.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content,
          codeContent: code,
          isClarification,
          questionIndex: currentQuestion,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to send message");
      }

      const data: SendMessageResponse = await res.json();

      setMessages((prev) => [...prev.filter((m) => m.id !== optimisticMsg.id), ...data.messages]);

      if (isClarification) setPanel(true);
      if (inputModality === "voice") {
        const newEval = data.messages.find((m) => m.messageType === "evaluation");
        const newQuestion = data.messages.find(
          (m) => m.role === "interviewer" && m.messageType === "question",
        );
        if (newEval) setLastEvalId(newEval.id);
        setChainPlayId(newEval ? null : (newQuestion?.id ?? null));

        for (const msg of data.messages) {
          if (msg.role === "interviewer") {
            const textToRead = msg.feedback || msg.content;
            void synthesizeTTS(msg.id, textToRead).catch(() => setError("Audio unavailable. Please retry playback."));
          }
        }
      }

      if (data.isComplete) {
        setIsComplete(true);
        setFinalScore(data.finalScore ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setMessages((prev) => prev.filter((m) => m.id !== optimisticMsg.id));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVoiceRecordingComplete = async (blob: Blob) => {
    setVoiceError(null);
    setIsLoading(true);
    const transcript = await transcribeAudio(blob, {
      sessionId: initialSession.id,
      language: "en",
    });
    setIsLoading(false);
    if (transcript) {
      setPendingTranscript(transcript);
    } else {
      setVoiceError("Voice unavailable. Continue in text mode.");
      setInputModality("text");
    }
  };

  const synthesizeTTS = async (messageId: string, text: string) => {
    const url = await synthesizeAudio(text, {
      language: "en",
      speed: ttsSpeed,
    });
    if (url) {
      audioObjects.current.add(url);
      setAudioUrls((prev) => new Map(prev).set(messageId, url));
    } else {
      setVoiceError("Playback unavailable. You can still answer by microphone or text.");
    }
  };

  const spoken = useRef(new Set<string>());
  useEffect(() => {
    const question = initialMessages.findLast((m) => m.messageType === "question");
    if (
      !question ||
      inputModality !== "voice" ||
      spoken.current.has(question.id) ||
      currentQuestion !== question.questionIndex
    )
      return;
    spoken.current.add(question.id);
    setChainPlayId(question.id);
    void synthesizeTTS(question.id, question.content);
    // Speak the active question once per visit, even in React strict mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputModality, initialMessages, currentQuestion]);

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex shrink-0 items-center gap-3 border-b bg-card px-4 py-3 sm:px-6">
        <InterviewBrand />
        <div className="min-w-0 flex-1 sm:border-l sm:pl-4">
          <h1 className="truncate text-base font-semibold capitalize">
            {initialSession.category.replaceAll("_", " ")} practice
          </h1>
          <p className="text-xs text-muted-foreground">
            {initialSession.difficulty} ·{" "}
            {initialSession.feedbackMode === "silent" ? "Feedback at the end" : "Live feedback"}
          </p>
        </div>
        <span className="flex items-center gap-2 text-sm tabular-nums">
          <Clock className="size-4 text-muted-foreground" />
          {formatTime(elapsed)}
        </span>
        <Button
          variant="outline"
          size="icon"
          aria-label="Toggle transcript"
          aria-controls="practice-transcript"
          onClick={() => setPanel(!scrollRef.current?.offsetWidth)}
        >
          <PanelRight className="size-4" />
        </Button>
      </header>
      <div className="h-0.5 shrink-0 bg-muted">
        <div className="h-full bg-primary transition-all" style={{ width: String(progress) + "%" }} />
      </div>
      <div className="relative flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto px-5 py-4">
          <div className="m-auto flex w-full max-w-2xl flex-col items-center gap-3 text-center">
            {isComplete ? (
              <>
                <h2 className="text-2xl font-semibold">Practice complete</h2>
                {finalScore != null && (
                  <p className="mb-3 rounded-2xl border bg-card px-8 py-5 text-4xl font-semibold tabular-nums">{Math.round(finalScore)}<span className="text-lg text-muted-foreground"> / 100</span></p>
                )}
                <Button asChild>
                  <Link href={"/training/session/" + initialSession.id + "/results"}>View results</Link>
                </Button>
                <Button asChild variant="ghost">
                  <Link href="/training/dashboard">Back to practice</Link>
                </Button>
              </>
            ) : (
              <>
                <VoiceOrb state={state} audioLevel={playing || recording ? 0.55 : 0} />
                <p className="text-sm font-medium text-muted-foreground">
                  Question {currentQuestion} of {initialSession.totalQuestions}
                  {initialSession.timerEnabled && " · " + formatTime(questionElapsed)}
                </p>
                <h2 className="whitespace-pre-wrap text-xl font-medium leading-snug tracking-tight [overflow-wrap:anywhere] sm:text-2xl">
                  {question?.content}
                </h2>
                <p role="status" className="text-sm text-muted-foreground">
                  {recording
                    ? "Listening…"
                    : playing
                      ? "Speaking…"
                      : isLoading
                        ? "Processing…"
                        : pendingTranscript != null
                          ? "Review your answer before sending."
                          : inputModality === "voice"
                            ? "Select Record to answer."
                            : "Ctrl or ⌘ + Enter to send"}
                </p>
              </>
            )}
          </div>
        </main>
        <aside
          id="practice-transcript"
          className={clsx(
            "absolute inset-0 z-10 flex-col border-l bg-card md:static md:w-[35%] md:max-w-md",
            panel === null ? "hidden md:flex" : panel ? "flex" : "hidden",
          )}
        >
          <div className="flex items-center justify-between border-b px-4 py-2">
            <h2 className="text-sm font-semibold">Interview transcript</h2>
            <Button
              size="icon"
              variant="ghost"
              aria-label="Close transcript"
              onClick={() => setPanel(false)}
            >
              <X className="size-4" />
            </Button>
          </div>
          <div
            ref={scrollRef}
            className="flex-1 space-y-5 overflow-y-auto p-4"
            onPlayCapture={() => setPlaying(true)}
            onPauseCapture={() => setPlaying(false)}
            onEndedCapture={() => setPlaying(false)}
          >
            {messages.map((msg) => (
              <MessageBubble
                key={msg.id}
                message={msg}
                speed={ttsSpeed}
                onDemandAudioUrl={audioUrls.get(msg.id)}
                onRequestTTS={
                  inputModality === "voice" ? (text) => synthesizeTTS(msg.id, text) : undefined
                }
                triggerPlay={chainPlayId === msg.id}
                onAudioEnded={
                  msg.id === lastEvalId
                    ? () => {
                        const evalIdx = messages.findIndex((m) => m.id === lastEvalId);
                        const nextQ = messages
                          .slice(evalIdx + 1)
                          .find((m) => m.role === "interviewer" && m.messageType === "question");
                        if (nextQ) setChainPlayId(nextQ.id);
                      }
                    : undefined
                }
              />
            ))}
          </div>
        </aside>
      </div>
      {!elapsed && !isFinishing && !isComplete && <Link href="/training/dashboard" className="p-3 text-center underline">Return to practice</Link>}
      {(error || voiceError) && (
        <div role="alert" className="p-2 text-center text-sm text-destructive">
          {error || voiceError}
          {error && lastAttempt && !isLoading && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                handleSend(lastAttempt.content, lastAttempt.isClarification, lastAttempt.code)
              }
            >
              Retry
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setError(null);
              setVoiceError(null);
            }}
          >
            Dismiss
          </Button>
        </div>
      )}
      {!isComplete && (
        <ChatInput
          recording={recording}
          onRecordingChange={setRecording}
          onEnd={() => setIsEndModalOpen(true)}
          onSend={handleSend}
          disabled={!elapsed || isLoading || isComplete}
          isLoading={isLoading}
          isSilentMode={initialSession.feedbackMode === "silent"}
          isCodeSession={initialSession.category === "coding"}
          inputModality={inputModality}
          onModalityChange={mode=>mode==="voice" && initialSession.language==="en" && initialSession.category!=="coding" ? onVoice(messages):setInputModality(mode)}
          onVoiceRecordingComplete={handleVoiceRecordingComplete}
          onMicError={(msg) => {
            setVoiceError(msg);
            setInputModality("text");
          }}
          pendingTranscript={pendingTranscript}
          onTranscriptChange={setPendingTranscript}
          onTranscriptDismiss={() => setPendingTranscript(null)}
          ttsSpeed={ttsSpeed}
          onTtsSpeedChange={setTtsSpeed}
        />
      )}

      <EndSessionModal
        canFinish={messages.some((m) => m.role === "candidate" && m.messageType === "message")}
        isOpen={isEndModalOpen}
        onClose={() => setIsEndModalOpen(false)}
        onFinish={handleFinish}
        onDiscard={handleDiscard}
        isLoading={isFinishing}
      />
    </div>
  );
}
