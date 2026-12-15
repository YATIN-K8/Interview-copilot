"use client";

import { clsx } from "clsx";
import { Bookmark, BookmarkCheck, Volume2 } from "lucide-react";
import { useState } from "react";
import type { SessionMessageDTO } from "@/training/types/session";
import { AudioPlayback } from "./voice/AudioPlayback";

function BookmarkButton({
  messageId,
  initialBookmarkId,
}: {
  messageId: string;
  initialBookmarkId?: string | null;
}) {
  const [bookmarkId, setBookmarkId] = useState<string | null>(initialBookmarkId ?? null);
  const [loading, setLoading] = useState(false);

  const toggle = async () => {
    if (loading) return;
    setLoading(true);
    try {
      if (bookmarkId) {
        await fetch(`/api/training/bookmarks/${bookmarkId}`, { method: "DELETE" });
        setBookmarkId(null);
      } else {
        const res = await fetch("/api/training/bookmarks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messageId }),
        });
        const data = await res.json();
        setBookmarkId(data.id);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <button
      onClick={toggle}
      disabled={loading}
      title={bookmarkId ? "Remove bookmark" : "Bookmark this question"}
      className={clsx(
        "flex h-6 w-6 items-center justify-center rounded transition-all",
        bookmarkId ? "text-primary opacity-100" : "text-muted-foreground hover:text-primary",
      )}
    >
      {bookmarkId ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
    </button>
  );
}

interface MessageBubbleProps {
  speed?: number;
  message: SessionMessageDTO;
  onDemandAudioUrl?: string;
  onRequestTTS?: (text: string) => void;
  /** When true, audio plays immediately (chaining: after evaluation ends, next question plays). */
  triggerPlay?: boolean;
  /** Called when this message's audio finishes playing naturally. */
  onAudioEnded?: () => void;
}

export function MessageBubble({
  speed,
  message,
  onDemandAudioUrl,
  onRequestTTS,
  triggerPlay,
  onAudioEnded,
}: MessageBubbleProps) {
  const evaluation = message.messageType === "evaluation";
  const question = message.messageType === "question";
  return (
    <article className="space-y-2 border-b border-border/60 pb-4 text-sm leading-6 [overflow-wrap:anywhere]">
      <div className="flex items-center gap-2 font-medium">
        {message.role === "candidate" ? "You" : evaluation ? "Feedback" : "Interviewer"}
        {question && (
          <>
            <span className="mr-auto text-xs text-muted-foreground">Q{message.questionIndex}</span>
            <BookmarkButton messageId={message.id} initialBookmarkId={message.bookmarkId} />
          </>
        )}
        {evaluation && message.score != null && (
          <span className="ml-auto text-primary">{message.score}/100</span>
        )}
        {onRequestTTS && !onDemandAudioUrl && message.role === "interviewer" && (
          <button
            aria-label="Read aloud"
            onClick={() => onRequestTTS(message.feedback || message.content)}
          >
            <Volume2 className="size-4" />
          </button>
        )}
      </div>
      <p className="whitespace-pre-wrap leading-5">{message.feedback || message.content}</p>
      {message.codeContent && (
        <pre className="overflow-auto rounded-md bg-muted p-2 text-xs">{message.codeContent}</pre>
      )}
      {message.criteria &&
        Object.entries(message.criteria).map(([key, value]) => (
          <div key={key} className="flex justify-between text-xs text-muted-foreground">
            <span>{key}</span>
            {value}
          </div>
        ))}
      {message.modelAnswer && (
        <details>
          <summary className="cursor-pointer text-primary">Model answer</summary>
          {message.modelAnswer}
        </details>
      )}
      {onDemandAudioUrl && (
        <AudioPlayback
          speed={speed}
          src={onDemandAudioUrl}
          autoPlay={evaluation}
          triggerPlay={triggerPlay}
          onEnded={onAudioEnded}
        />
      )}
    </article>
  );
}
