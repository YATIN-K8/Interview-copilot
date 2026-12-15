"use client";

import { useEffect } from "react";
import { Mic, Loader2, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMicrophone } from "./useMicrophone";

interface MicButtonProps {
  onRecordingComplete: (blob: Blob) => void;
  onError: (message: string) => void;
  disabled?: boolean;
  onRecordingChange: (active: boolean) => void;
}

export function MicButton({
  onRecordingChange,
  onRecordingComplete,
  onError,
  disabled = false,
}: MicButtonProps) {
  const { status, errorMessage, audioBlob, startRecording, stopRecording, reset } = useMicrophone();

  // When audioBlob is ready (status === "processing"), notify parent
  useEffect(() => {
    if (audioBlob && status === "processing") {
      onRecordingComplete(audioBlob);
      reset();
    }
  }, [audioBlob, status, onRecordingComplete, reset]);

  // Surface mic errors to parent
  useEffect(() => {
    if (status === "error" && errorMessage) {
      onError(errorMessage);
      reset();
    }
  }, [status, errorMessage, onError, reset]);

  const isRecording = status === "recording";
  const isProcessing = status === "processing" || status === "requesting";

  useEffect(() => {
    onRecordingChange(isRecording);
  }, [isRecording, onRecordingChange]);
  return (
    <Button
      size="icon"
      variant={isRecording ? "destructive" : "default"}
      className="size-10 rounded-full"
      disabled={disabled || isProcessing}
      aria-label={isRecording ? "Stop recording" : "Record answer"}
      onClick={isRecording ? stopRecording : startRecording}
    >
      {isProcessing ? (
        <Loader2 className="size-4 animate-spin" />
      ) : isRecording ? (
        <Square className="size-4" />
      ) : (
        <Mic className="size-4" />
      )}
    </Button>
  );
}
