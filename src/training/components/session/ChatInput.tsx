"use client";

import { useState, useRef, useCallback } from "react";
import { Send, HelpCircle, PhoneOff, Code2, Keyboard, Mic } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CodeEditor } from "./CodeEditor";
import { MicButton } from "./voice/MicButton";

const TTS_SPEEDS = [
  { value: 0.75, label: "0.75×" },
  { value: 1, label: "1×" },
  { value: 1.25, label: "1.25×" },
  { value: 1.5, label: "1.5×" },
];

interface ChatInputProps {
  onSend: (content: string, isClarification?: boolean, code?: string) => void;
  disabled: boolean;
  isLoading: boolean;
  isSilentMode?: boolean;
  isCodeSession?: boolean;
  recording: boolean;
  onRecordingChange: (active: boolean) => void;
  onEnd: () => void;
  inputModality?: "text" | "voice";
  onModalityChange?: (modality: "text" | "voice") => void;
  onVoiceRecordingComplete: (blob: Blob) => void;
  onMicError: (message: string) => void;
  pendingTranscript?: string | null;
  onTranscriptChange?: (updated: string) => void;
  onTranscriptDismiss?: () => void;
  ttsSpeed?: number;
  onTtsSpeedChange?: (speed: number) => void;
}

export function ChatInput({
  recording,
  onRecordingChange,
  onEnd,
  onSend,
  disabled,
  isLoading,
  isSilentMode = false,
  isCodeSession = false,
  inputModality = "text",
  onModalityChange,
  onVoiceRecordingComplete,
  onMicError,
  pendingTranscript,
  onTranscriptChange,
  onTranscriptDismiss,
  ttsSpeed = 1,
  onTtsSpeedChange,
}: ChatInputProps) {
  const [value, setValue] = useState("");
  const [isClarifying, setIsClarifying] = useState(false);
  const [showEditor, setShowEditor] = useState(false);
  const [codeValue, setCodeValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleSubmit = useCallback(() => {
    const trimmed = (pendingTranscript ?? value).trim();
    const hasCode = showEditor && codeValue.trim();

    if (disabled || recording || (!trimmed && !hasCode)) return;

    // Use a placeholder if content is empty but code is present (to satisfy backend/AI)
    const finalContent = trimmed || (hasCode ? "[Code Submission]" : "");

    onSend(finalContent, isClarifying, hasCode ? codeValue : undefined);
    if (pendingTranscript != null) onTranscriptDismiss?.();
    else setValue("");
    setIsClarifying(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }, [
    recording,
    pendingTranscript,
    onTranscriptDismiss,
    value,
    disabled,
    isClarifying,
    onSend,
    showEditor,
    codeValue,
  ]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleInput = () => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = "auto";
      el.style.height = Math.min(el.scrollHeight, 200) + "px";
    }
  };

  const voice = inputModality === "voice";
  const preview = pendingTranscript != null;
  const locked = disabled || isLoading || recording;
  const canSend = (pendingTranscript ?? value).trim() || (showEditor && codeValue.trim());
  return (
    <footer className="max-h-[55dvh] shrink-0 overflow-y-auto border-t bg-card p-3">
      <div className="mx-auto max-w-2xl space-y-3">
        {showEditor && <CodeEditor value={codeValue} onChange={setCodeValue} />}
        {(!voice || preview) && (
          <div className="flex items-end gap-2 rounded-xl border bg-background p-2 focus-within:ring-1 focus-within:ring-ring">
            <textarea
              aria-label={isClarifying ? "Clarification" : "Your answer"}
              ref={textareaRef}
              rows={1}
              className="max-h-32 min-w-0 flex-1 resize-none bg-transparent p-2 text-sm focus-visible:outline-primary"
              value={pendingTranscript ?? value}
              onChange={(e) =>
                preview ? onTranscriptChange?.(e.target.value) : setValue(e.target.value)
              }
              onInput={handleInput}
              onKeyDown={handleKeyDown}
              disabled={disabled}
              placeholder={
                isClarifying
                  ? "Ask for clarification…"
                  : isSilentMode
                    ? "Type your answer for review at the end…"
                    : "Type your answer…"
              }
            />
            {preview && (
              <Button size="sm" variant="ghost" onClick={onTranscriptDismiss}>
                Retake
              </Button>
            )}
            <Button
              size="icon"
              className="size-9 rounded-full"
              aria-label="Send answer"
              title="Send (Ctrl + Enter)"
              onClick={handleSubmit}
              disabled={!canSend || locked}
            >
              <Send className="size-4" />
            </Button>
          </div>
        )}
        <div className="flex items-start justify-center gap-3 text-xs text-muted-foreground sm:gap-6 [&>div]:flex [&>div]:flex-col [&>div]:items-center [&>div]:gap-1">
          {voice && !preview && (
            <div>
              <MicButton
                onRecordingChange={onRecordingChange}
                onRecordingComplete={onVoiceRecordingComplete}
                onError={onMicError}
                disabled={disabled}
              />
              {recording ? "Stop" : "Record"}
            </div>
          )}
          <div>
            <Button
              size="icon"
              variant="outline"
              className="size-10 rounded-full"
              disabled={locked || preview}
              key={inputModality}
              aria-label={voice ? "Switch to text" : "Switch to voice"}
              onClick={() => onModalityChange?.(voice ? "text" : "voice")}
            >
              {voice ? <Keyboard className="size-4" /> : <Mic className="size-4" />}
            </Button>
            {voice ? "Text" : "Voice"}
          </div>
          <div>
            <Button
              size="icon"
              variant={isClarifying ? "default" : "outline"}
              className="size-10 rounded-full"
              aria-label="Clarify"
              aria-pressed={isClarifying}
              disabled={locked}
              onClick={() => {
                setIsClarifying(!isClarifying);
                textareaRef.current?.focus();
              }}
            >
              <HelpCircle className="size-4" />
            </Button>
            Clarify
          </div>
          {isCodeSession && (
            <div>
              <Button
                size="icon"
                variant={showEditor ? "default" : "outline"}
                className="size-10 rounded-full"
                aria-label="Code editor"
                aria-pressed={showEditor}
                disabled={locked}
                onClick={() => setShowEditor(!showEditor)}
              >
                <Code2 className="size-4" />
              </Button>
              Code
            </div>
          )}
          {voice && (
            <div>
              <select
                aria-label="Playback speed"
                className="h-10 rounded-full border bg-background px-1"
                value={ttsSpeed}
                onChange={(e) => onTtsSpeedChange?.(Number(e.target.value))}
              >
                {TTS_SPEEDS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              Speed
            </div>
          )}
          <div>
            <Button
              size="icon"
              variant="destructive"
              disabled={locked}
              aria-label="End interview"
              className="size-10 rounded-full"
              onClick={onEnd}
            >
              <PhoneOff className="size-4" />
            </Button>
            End
          </div>
        </div>
        {isClarifying && (
          <p className="text-center text-xs text-muted-foreground">
            Asking for clarification will keep you on this question.
          </p>
        )}
      </div>
    </footer>
  );
}
