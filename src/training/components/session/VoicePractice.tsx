"use client";
import { practiceRemaining } from "@/lib/ai/allowances";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, PanelRight, X, Mic, MicOff, PhoneOff, Play, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { InterviewBrand } from "@/components/ui/antifirm-logo";
import { VoiceOrb } from "@/components/voice/VoiceOrb";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import type { SessionData } from "./ChatContainer";
import type { SessionMessageDTO, SendMessageResponse } from "@/training/types/session";
import { synthesizeAudio, transcribeAudio } from "@/training/lib/interaction";

type Stage = "ready" | "thinking" | "speaking" | "listening" | "paused" | "error" | "complete";
type Prompt = Pick<SessionMessageDTO, "id" | "content" | "questionIndex" | "messageType">;
export function VoicePractice({
  session,
  messages,
}: {
  session: SessionData;
  messages: SessionMessageDTO[];
}) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("ready");
  const [error, setError] = useState("");
  const [level, setLevel] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [remaining,setRemaining] = useState(() => Math.max(0,practiceRemaining(session.createdAt,session.allowanceMinutes)));
  const expired = useRef(false);
  const [heard, setHeard] = useState(false);
  const prompt = useRef<Prompt>(
    messages.findLast((m) => ["question", "follow_up"].includes(m.messageType))!,
  );
  const [panel, setPanel] = useState<boolean | null>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const [lines, setLines] = useState(() =>
    messages
      .filter((m) => ["question", "voice_answer", "follow_up", "message"].includes(m.messageType))
      .map((m) => {
        // Grading stores the whole discussion. Only its final answer is new here.
        const grouped = m.messageType === "message" &&
          messages.some((t) => t.messageType === "voice_answer" && t.questionIndex === m.questionIndex);
        const content = grouped ? m.content.split("\n\nCandidate: ").at(-1)! : m.content;
        return { role: m.role, content };
      }),
  );
  const [question, setQuestion] = useState(prompt.current);
  const [questionStart, setQuestionStart] = useState(0);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    const el = transcriptRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines, panel]);
  function append(role: string, content: string) {
    setLines((prev) => [...prev, { role, content }]);
  }
  const retry = useRef<() => void>(() => {});
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const speaker = useRef<HTMLAudioElement>(null);
  const cancel = useRef<() => void>(() => {});
  const finishing = useRef(false);
  const stop = useRef<() => void>(() => {});
  const mounted = useRef(false);
  const url = useRef("");
  const result = "/training/session/" + session.id + "/results";
  const started = useRef(0);
  const asked = useRef(
    messages.some(
      (m) => m.messageType === "voice_answer" && m.questionIndex === prompt.current.questionIndex,
    ),
  );
  function release() {
    cancel.current();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    void context.current?.close();
    context.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
  }
  useEffect(() => {
    mounted.current = true;
    const el = speaker.current;
    const interval = setInterval(() => {
      setRemaining(Math.max(0,practiceRemaining(session.createdAt,session.allowanceMinutes)));
      if (started.current) setElapsed(Math.floor((Date.now() - started.current) / 1000));
    }, 1000);
    return () => {
      mounted.current = false;
      clearInterval(interval);
      el?.pause();
      release();
    };
  }, [session.createdAt,session.allowanceMinutes]);
  function fail(message: string, again: () => void) {
    if (!mounted.current) return;
    retry.current = again;
    setError(message);
    setStage("error");
    setLevel(0);
    stream.current?.getTracks().forEach((t) => (t.enabled = false));
  }
  async function playLocalClip(intro: string) {
    const el = speaker.current;
    if (!intro) return false;
    try {
      if (!el || !mounted.current || expired.current) return false;
      return await new Promise<boolean>(resolve => {
        const timer = setTimeout(() => done(false), 30000);
        function done(ok: boolean) {
          clearTimeout(timer);
          if (el) el.onplaying = el.onended = el.onerror = el.onpause = null;
          if (mounted.current && !expired.current) { setStage("thinking"); setLevel(0); }
          resolve(ok);
        }
        el.onplaying = () => { setStage("speaking"); setLevel(0.65); };
        el.onended = () => done(true);
        el.onerror = () => done(false);
        el.onpause = () => done(el.ended);
        el.src = intro;
        void el.play().catch(() => done(false));
      });
    } finally { URL.revokeObjectURL(intro); }
  }
  async function speak(text: string, closing = false) {
    setStage("thinking");
    setLevel(0);
    const src = await synthesizeAudio(text, { language: "en", playLocalClip });
    if (!mounted.current || (expired.current && !closing)) {
      if (src) URL.revokeObjectURL(src);
      return;
    }
    const el = speaker.current!;
    const finish = () => {
      if (!mounted.current) return;
      if (closing) {
        setStage("complete");
        router.push(result);
      } else listen();
    };
    const failed = () =>
      closing
        ? finish()
        : fail("Could not play the question. Check your audio and retry.", () => speak(text));
    if (!src) return failed();
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = src;
    el.src = src;
    el.onended = finish;
    el.onerror = failed;
    el.onplaying = () => {
      setStage("speaking");
      setLevel(0.65);
    };
    try {
      await el.play();
    } catch {
      failed();
    }
  }
  useEffect(() => {
    if ((navigator as Navigator & {connection?: {saveData?: boolean}}).connection?.saveData) return;
    void import("@/lib/voice/local-speech").then(m => m.preloadLocalSpeech()).catch(() => {});
  }, []);
  async function start() {
    setStage("thinking");
    try {
      const ctx = new AudioContext();
      context.current = ctx;
      await ctx.resume();
      if (!mounted.current) return;
      const source = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (!mounted.current) {
        source.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = source;
      source.getTracks().forEach((t) => (t.enabled = false));
      started.current = Date.now();
      const q = prompt.current;
      const greeting =
        q.messageType === "question" && q.questionIndex === 1
          ? "Hi, I'm Tiya. Let's work through a " +
            session.category.replaceAll("_", " ") +
            " problem together. "
          : "";
      await speak(greeting + q.content);
    } catch {
      release();
      fail("Allow microphone access to start your interview.", start);
    }
  }

  function listen() {
    if (practiceRemaining(session.createdAt,session.allowanceMinutes) <= 0) { setStage("paused"); return; }
    const ctx = context.current,
      mic = stream.current;
    if (!ctx || !mic?.active)
      return fail("Reconnect your microphone to continue.", () => {
        release();
        void start();
      });
    cancel.current();
    finishing.current = false;
    mic.getTracks().forEach((t) => (t.enabled = true));
    const input = ctx.createMediaStreamSource(mic);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    input.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const recorder = new MediaRecorder(mic);
    const parts: Blob[] = [];
    let voiced = 0,
      lastSpeech = 0,
      active = true;
    const began = performance.now();
    setHeard(false);
    setLevel(0);
    setStage("listening");
    recorder.ondataavailable = (e) => {
      if (e.data.size) parts.push(e.data);
    };
    recorder.onstop = () => {
      if (mounted.current) void transcribe(new Blob(parts, { type: recorder.mimeType }));
    };
    recorder.start(250);
    function halt(send = false) {
      if (!active) return;
      active = false;
      clearInterval(timer);
      input.disconnect();
      analyser.disconnect();
      mic!.getTracks().forEach((t) => (t.enabled = false));
      if (!send) recorder.onstop = null;
      if (recorder.state !== "inactive") recorder.stop();
      setLevel(0);
      if (send) setStage("thinking");
    }
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      let energy = 0;
      for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i];
      const rms = Math.sqrt(energy / samples.length);
      setLevel(Math.min(1, rms * 9));
      const now = performance.now();
      if (rms > 0.014) {
        voiced++;
        lastSpeech = now;
        if (voiced === 6) setHeard(true);
      }
      if (voiced >= 6 && (now - lastSpeech > 1800 || now - began > 300000)) halt(true);
      else if (voiced < 6 && now - began > 45000) {
        halt();
        setStage("paused");
      }
    }, 50);
    cancel.current = () => halt();
    stop.current = () => halt(true);
  }
  async function transcribe(blob: Blob) {
    const content = await transcribeAudio(blob, { sessionId: session.id, language: "en" });
    if (!mounted.current) return;
    if (!content?.trim()) return fail("I couldn't transcribe that answer. Try speaking again.", listen);
    const finish = finishing.current;
    finishing.current = false;
    append("candidate", content);
    await send(content, finish);
  }
  async function send(content: string, finish = false) {
    setStage("thinking");
    const q = prompt.current;
    try {
      const res = await fetch("/api/training/sessions/" + session.id + "/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ replyTo: q.id, questionIndex: q.questionIndex, content, finish }),
      });
      if (!res.ok) {
        if (res.status === 409)
          return fail("This turn has changed. Reload to resume.", () => window.location.reload());
        throw Error(res.status === 429 ? "Practice allowance reached." : "Could not save this answer.");
      }
      const data: SendMessageResponse = await res.json();
      if (!mounted.current) return;
      if (data.isComplete) {
        release();
        started.current = 0;
        setClosing(true);
        await speak(
          "Thanks for walking me through your thinking. That's everything for today. Let's take a look at your feedback.",
          true,
        );
        return;
      }
      const next = data.messages.findLast(
        (m) => m.messageType === "question" || m.messageType === "follow_up",
      );
      if (!next) throw Error("Missing next question.");
      prompt.current = next;
      setQuestion(next);
      setQuestionStart(Math.floor((Date.now() - started.current) / 1000));
      append("interviewer", next.content);
      asked.current = next.messageType === "follow_up";
      await speak(next.content);
    } catch (err) {
      fail(err instanceof Error ? err.message : "Connection lost.", () => send(content, finish));
    }
  }
  const listening = stage === "listening";
  const paused = stage === "paused";
  useEffect(() => {
    if (remaining || expired.current || closing || stage === "complete" || stage === "thinking") return;
    expired.current = true;
    if (stage === "listening" && heard) {
      finishing.current = true;
      stop.current();
      return;
    }
    speaker.current?.pause();
    release();
    if (asked.current) {
      void send("",true);
      return;
    }
    const finishSaved = async () => {
      setStage("thinking");
      try {
        const response = await fetch("/api/training/sessions/" + session.id,{
          method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"finish"}),
        });
        if (response.ok) return router.push(result);
        if (response.status === 409) return fail("Time is up. No graded answers were saved.",()=>router.push("/training/dashboard"));
      } catch { /* keep the saved answers available for retry */ }
      fail("Could not open the report. Try again.",finishSaved);
    };
    void finishSaved();
  });
  const status = {
    ready: "Ready to start",
    thinking: "Thinking…",
    speaking: "Tiya is speaking",
    listening: "Listening",
    paused: "Microphone paused",
    error,
    complete: "Opening results…",
  }[stage];
  const seconds = Math.max(0, elapsed - questionStart);
  return (
    <div className="flex h-dvh flex-col bg-background">
      <audio ref={speaker} hidden />
      <header className="flex items-center gap-2 border-b bg-card px-3 py-3 sm:gap-4 sm:px-5">
        <InterviewBrand />
        <h1 className="min-w-0 flex-1 truncate font-semibold capitalize sm:border-l sm:pl-4">
          {session.category.replaceAll("_", " ")} practice
        </h1>
        <span className="flex items-center gap-2 text-sm tabular-nums">
          <Clock className="size-4" />
          {String(Math.floor(remaining / 60)).padStart(2, "0")}:{String(remaining % 60).padStart(2, "0")}
        </span>
        <Button
          aria-controls="voice-transcript"
          variant="outline"
          size="icon"
          aria-label="Toggle transcript"
          onClick={() => setPanel(!transcriptRef.current?.offsetWidth)}
        >
          <PanelRight className="size-4" />
        </Button>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col overflow-auto px-5 py-4">
          <div className="m-auto flex w-full max-w-2xl flex-col items-center gap-3 text-center">
            <VoiceOrb
              state={listening || stage === "speaking" || stage === "thinking" ? stage : "idle"}
              audioLevel={level}
            />
            {!closing && (
              <>
                <p className="text-sm text-muted-foreground">
                  Question {question.questionIndex} of {session.totalQuestions}
                  {question.messageType === "follow_up" && " · Follow-up"}
                  {session.timerEnabled &&
                    " · " +
                      String(Math.floor(seconds / 60)).padStart(2, "0") +
                      ":" +
                      String(seconds % 60).padStart(2, "0")}
                </p>
                <h2 className="whitespace-pre-wrap text-xl font-medium leading-snug tracking-tight [overflow-wrap:anywhere] sm:text-2xl">
                  {question.content}
                </h2>
              </>
            )}
            <span role="status" className="text-sm text-muted-foreground">
              {status}
            </span>
            {stage === "ready" && (
              <Button onClick={start}>
                <Play className="mr-2 size-4" />
                Start interview
              </Button>
            )}
            {stage === "error" && error === "Practice allowance reached." && (
              <Link className="text-sm text-primary underline" target="_blank" rel="noopener noreferrer" href="/settings/ai">
                Connect a personal provider
              </Link>
            )}
            {stage === "error" && <Button onClick={() => retry.current()}>Retry</Button>}
          </div>
        </main>
        <aside
          id="voice-transcript"
          className={
            "absolute inset-0 z-10 flex-col border-l bg-card md:static md:w-[35%] md:max-w-md " +
            (panel === null ? "hidden md:flex" : panel ? "flex" : "hidden")
          }
        >
          <div className="flex items-center justify-between border-b px-4 py-2">
            <h2 className="text-sm font-semibold">Interview transcript</h2>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Close transcript"
              onClick={() => setPanel(false)}
            >
              <X className="size-4" />
            </Button>
          </div>
          <div role="log" ref={transcriptRef} className="flex-1 space-y-5 overflow-y-auto p-4">
            {lines.map((line, i) => (
              <article key={i} className="space-y-1.5 border-b border-border/60 pb-4 text-sm leading-6 [overflow-wrap:anywhere]">
                <h3
                  className={line.role === "candidate" ? "font-semibold" : "font-semibold text-primary"}
                >
                  {line.role === "candidate" ? "You" : "Tiya"}
                </h3>
                <p className="whitespace-pre-wrap leading-5">{line.content}</p>
              </article>
            ))}
          </div>
        </aside>
      </div>
      <footer className="flex justify-center gap-4 border-t bg-card p-4">
        <Button
          variant="outline"
          className="rounded-full"
          size="icon"
          disabled={!listening && !paused}
          aria-label={paused ? "Resume microphone" : "Pause microphone"}
          title={paused ? "Resume" : "Pause and restart answer"}
          onClick={() => {
            if (paused) listen();
            else {
              cancel.current();
              setStage("paused");
            }
          }}
        >
          {paused ? <MicOff className="size-4" /> : <Mic className="size-4" />}
        </Button>
        <Button
          variant="outline"
          className="rounded-full"
          size="icon"
          disabled={!listening && !paused}
          aria-label="Repeat question"
          title="Repeat question"
          onClick={() => {
            cancel.current();
            void speak(prompt.current.content);
          }}
        >
          <Volume2 className="size-4" />
        </Button>
        <Button
          variant="destructive"
          className="rounded-full"
          size="icon"
          aria-label="End interview"
          title="End interview"
          disabled={stage === "thinking" || stage === "complete" || stage === "speaking"}
          onClick={() => {
            if (listening && heard) {
              finishing.current = true;
              stop.current();
              return;
            }
            if (listening) {
              cancel.current();
              setStage("paused");
            }
            setConfirm(true);
          }}
        >
          <PhoneOff className="size-4" />
        </Button>
      </footer>
      <Dialog open={confirm && remaining > 0} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>End practice?</DialogTitle>
            <DialogDescription>
              {asked.current
                ? "Score your answers so far or return to practice."
                : "You can resume your session from History."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => router.push("/training/history")}>
              Leave
            </Button>
            {asked.current && (
              <Button
                onClick={() => {
                  setConfirm(false);
                  void send("", true);
                }}
              >
                Finish and score
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
