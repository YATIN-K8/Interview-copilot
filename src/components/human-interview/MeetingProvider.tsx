"use client";

/**
 * MeetingProvider — React context that manages LiveKit token state.
 * Ported from Antifirm's MeetingContext.tsx.
 * Used by InterviewRoom to obtain token/URL for the LiveKitRoom component.
 */

import React, { createContext, useContext, useState, useRef, useCallback } from "react";
import { apiClient } from "@/lib/interviewer-client";

interface MeetingState {
  isConnected: boolean;
  isMuted: boolean;
  isCameraOn: boolean;
  error: string | null;
  participants: { id: string; name: string; isLocal: boolean }[];
}

export interface ChatMessage {
  id: string;
  message: string;
  from: { name: string; isLocal: boolean };
  timestamp: number;
}

export interface TranscriptSegment {
  speaker: "interviewer" | "candidate";
  text: string;
  time: string;
  questionNum?: number;
  startedAt?: number;
}

interface MeetingAdapter {
  state: MeetingState;
  joinRoom: (roomId: string, participantName: string, role: "interviewer" | "candidate") => Promise<void>;
  leaveRoom: () => Promise<void>;
  toggleMic: () => void;
  toggleCamera: () => void;
  localVideoRef: React.RefObject<HTMLVideoElement | null>;
  livekitToken: string | null;
  livekitUrl: string | null;
  // Chat bridge — populated by MeetingPanel once inside LiveKitRoom
  chatMessages: ChatMessage[];
  sendChat: (msg: string) => Promise<void>;
  isSendingChat: boolean;
  _setChatBridge: (bridge: { messages: ChatMessage[]; send: (m: string) => Promise<void>; isSending: boolean }) => void;
  // Diarized transcript & live speaker state
  transcript: TranscriptSegment[];
  activeSpeaker: "interviewer" | "candidate" | "idle";
  addTranscriptSegment: (segment: TranscriptSegment) => void;
  setActiveSpeaker: (speaker: "interviewer" | "candidate" | "idle") => void;
  setOnCandidateSpokeListener: (listener: (latestAnswer: string) => void) => void;
}

const MeetingContext = createContext<MeetingAdapter | undefined>(undefined);

export const useMeeting = () => {
  const ctx = useContext(MeetingContext);
  if (!ctx) throw new Error("useMeeting must be used within MeetingProvider");
  return ctx;
};

export function MeetingProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<MeetingState>({
    isConnected: false,
    isMuted: true,
    isCameraOn: false,
    error: null,
    participants: [],
  });
  const [livekitToken, setLivekitToken] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [isSendingChat, setIsSendingChat] = useState(false);
  const sendChatRef = useRef<((m: string) => Promise<void>) | null>(null);

  // Real-time audio diarized transcript
  const [transcript, setTranscript] = useState<TranscriptSegment[]>([]);
  const [activeSpeaker, setActiveSpeakerState] = useState<"interviewer" | "candidate" | "idle">("idle");
  const onCandidateSpokeRef = useRef<((latestAnswer: string) => void) | null>(null);

  const addTranscriptSegment = useCallback((segment: TranscriptSegment) => {
    setTranscript((prev) => [...prev, segment]);
    if (segment.speaker === "candidate" && onCandidateSpokeRef.current) {
      onCandidateSpokeRef.current(segment.text);
    }
  }, []);

  const setActiveSpeaker = useCallback((speaker: "interviewer" | "candidate" | "idle") => {
    setActiveSpeakerState(speaker);
  }, []);

  const setOnCandidateSpokeListener = useCallback((listener: (latestAnswer: string) => void) => {
    onCandidateSpokeRef.current = listener;
  }, []);

  const sendChat = useCallback(async (msg: string) => {
    if (!sendChatRef.current) return;
    setIsSendingChat(true);
    try { await sendChatRef.current(msg); } finally { setIsSendingChat(false); }
  }, []);

  const _setChatBridge = useCallback((bridge: { messages: ChatMessage[]; send: (m: string) => Promise<void>; isSending: boolean }) => {
    setChatMessages(bridge.messages);
    sendChatRef.current = bridge.send;
  }, []);

  const joinRoom = async (roomId: string, participantName: string, role: "interviewer" | "candidate") => {
    try {
      const { token, livekit_url } = await apiClient.getMeetingToken(roomId, participantName, role === "interviewer");
      setLivekitToken(token);
      setLivekitUrl(livekit_url);
      setState({
        isConnected: true,
        isMuted: false,
        isCameraOn: false,
        error: null,
        participants: [{ id: "local", name: participantName, isLocal: true }],
      });
    } catch (err) {
      console.error("Failed to get LiveKit token:", err);
      setState((prev) => ({ ...prev, error: "Failed to connect to video service. Check LiveKit env vars." }));
    }
  };

  const leaveRoom = async () => {
    setTranscript([]);
    setActiveSpeakerState("idle");
    setLivekitToken(null);
    setLivekitUrl(null);
    setState({ isConnected: false, isMuted: false, isCameraOn: false, error: null, participants: [] });
  };

  const toggleMic = () => setState((prev) => ({ ...prev, isMuted: !prev.isMuted }));
  const toggleCamera = () => setState((prev) => ({ ...prev, isCameraOn: !prev.isCameraOn }));

  return (
    <MeetingContext.Provider
      value={{
        state,
        joinRoom,
        leaveRoom,
        toggleMic,
        toggleCamera,
        localVideoRef,
        livekitToken,
        livekitUrl,
        chatMessages,
        sendChat,
        isSendingChat,
        _setChatBridge,
        transcript,
        activeSpeaker,
        addTranscriptSegment,
        setActiveSpeaker,
        setOnCandidateSpokeListener,
      }}
    >
      {children}
    </MeetingContext.Provider>
  );
}
