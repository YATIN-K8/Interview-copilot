"use client";

/* eslint-disable @typescript-eslint/no-explicit-any */

import { INTERVIEWER_NAME } from "../../../../../lib/ai/interviewer-name";
import { AntiCheatingGuard } from "@/components/session/anti-cheating-banner";
import { IntervieweeOnboarding } from "@/components/session/interviewee-onboarding";
import { PreparingScreen } from "@/components/session/preparing-screen";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { trpc } from "@/lib/trpc/client";
import { CheckCircle2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const ChatInterface = dynamic(
  () => import("@/components/session/chat-interface").then((m) => m.ChatInterface),
  { ssr: false, loading: () => <PreparingScreen /> },
);
const VoiceInterface = dynamic(
  () => import("@/components/session/voice-interface").then((m) => m.VoiceInterface),
  { ssr: false, loading: () => <PreparingScreen /> },
);

export default function InviteSessionPage() {
  const params = useParams();
  const token = params.token as string;
  const { status: authStatus } = useSession();
  const requestedToken = useRef<string>();

  const [completed, setCompleted] = useState(false);
  const [integrityPaused, setIntegrityPaused] = useState(false);
  const [completionReason, setCompletionReason] = useState<string | undefined>();
  const [onboardingDone, setOnboardingDone] = useState(false);

  const handleComplete = (reason?: string) => {
    setCompletionReason(reason);
    setCompleted(true);
  };

  const { mutate, data, error, isLoading } = trpc.session.createFromInvite.useMutation();
  useEffect(() => {
    if (authStatus === "loading" || requestedToken.current === token) return;
    // React Strict Mode tears down the first mutation subscription immediately.
    // Only admit from the surviving effect, once per invitation.
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled || requestedToken.current === token) return;
      requestedToken.current = token;
      mutate({ inviteToken: token });
    });
    return () => { cancelled = true; };
  }, [token, mutate, authStatus]);

  if (requestedToken.current === token && error && !isLoading) {
    const unavailable = error.data?.code === "NOT_FOUND";
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md">
          <CardContent className="space-y-3 py-12 text-center">
            <h1 className="text-2xl font-bold">{unavailable ? "Interview unavailable" : "Could not open the interview"}</h1>
            <p className="text-muted-foreground">
              {unavailable ? "The invitation may have expired. Contact your recruiter for a new link." : error.message}
            </p>
            {!unavailable && <Button onClick={() => mutate({ inviteToken: token })}>Try again</Button>}
          </CardContent>
        </Card>
      </div>
    );
  }
  if (requestedToken.current !== token || !data || isLoading) {
    return <PreparingScreen title="Opening your interview" description="Checking your invitation and getting the room ready." />;
  }
  const { session, interview } = data;

  if (session.status === "ABANDONED" || completionReason === "INTEGRITY_LIMIT" || completionReason === "NO_ANSWERS") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md">
          <CardContent className="space-y-2 py-12 text-center">
            <h1 className="text-2xl font-bold">Interview ended</h1>
            <p className="text-muted-foreground">
              {completionReason === "NO_ANSWERS"
                ? "No answers were recorded. This interview is incomplete. Contact your recruiter for a new invitation."
                : "The session is closed. Contact your recruiter if you need a new invitation."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (completed || session.status === "COMPLETED") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/30 p-4">
        <Card className="w-full max-w-md">
          <CardContent className="py-12 text-center">
            <CheckCircle2 className="mx-auto h-16 w-16 text-secondary-500" />
            <h2 className="mt-4 text-2xl font-bold">Thank you!</h2>
            {completionReason === "TIME_LIMIT_EXCEEDED" && (
              <p className="mt-2 text-sm text-amber-600">
                Time is up. Your report will cover the answers you gave during this session.
              </p>
            )}
            <p className="mt-2 text-muted-foreground">
              Your interview has been completed successfully. We appreciate your
              time and thoughtful responses.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!onboardingDone) {
    return (
      <IntervieweeOnboarding
        interviewId={interview.id} sessionId={session.id}
        interviewTitle={interview.title}
        interviewDescription={interview.description}
        questionCount={interview.questions?.length ?? 0}
        timeLimitMinutes={interview.timeLimitMinutes ?? 5}
        language={interview.language}
        antiCheatingEnabled={!!interview.antiCheatingEnabled}
        voiceEnabled={!!interview.voiceEnabled}
        videoEnabled={!!interview.videoEnabled}
        onComplete={() => setOnboardingDone(true)}
      />
    );
  }

  const useVoice = interview.voiceEnabled;

  if (useVoice) {
    const interviewContext = {
      title: interview.title,
      objective: interview.objective,
      aiName: INTERVIEWER_NAME,
      aiTone: interview.aiTone,
      language: interview.language,
      followUpDepth: interview.followUpDepth,
      questions: interview.questions.map((q: any) => ({
        text: q.text,
        type: q.type,
        description: q.description,
        options: q.options,
        starterCode: q.starterCode as { language: string; code: string } | null,
        order: q.order,
      })),
    };

    return (
      <>
        <AntiCheatingGuard enabled={!!interview.antiCheatingEnabled} sessionId={session.id} onCancelled={() => handleComplete("INTEGRITY_LIMIT")} onWarningChange={setIntegrityPaused} />
        <VoiceInterface
          sessionId={session.id}
          interviewId={interview.id}
          interviewTitle={interview.title}
          aiName={INTERVIEWER_NAME}
          questionCount={interview.questions.length}
          interviewContext={interviewContext}
          durationMinutes={interview.timeLimitMinutes ?? 5}
          chatEnabled={!!interview.chatEnabled}
          onComplete={handleComplete}
          integrityPaused={integrityPaused}
          videoMode={!!interview.videoEnabled}
        />
      </>
    );
  }

  return (
    <>
      <AntiCheatingGuard enabled={!!interview.antiCheatingEnabled} sessionId={session.id} onCancelled={() => handleComplete("INTEGRITY_LIMIT")} onWarningChange={setIntegrityPaused} />
      <ChatInterface
        sessionId={session.id}
        interview={{
          ...interview,
          questions: interview.questions.map((q: any) => ({
            ...q,
            starterCode: q.starterCode as { language: string; code: string } | null,
          })),
        }}
        durationMinutes={interview.timeLimitMinutes ?? 5}
        onComplete={handleComplete}
      />
    </>
  );
}
