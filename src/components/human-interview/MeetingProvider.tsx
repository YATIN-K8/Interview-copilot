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
        isCameraOn: true,
        error: null,
        participants: [{ id: "local", name: participantName, isLocal: true }],
      });
    } catch (err) {
      console.error("Failed to get LiveKit token:", err);
      setState((prev) => ({ ...prev, error: "Failed to connect to video service. Check LiveKit env vars." }));
    }
  };

  const leaveRoom = async () => {
    setLivekitToken(null);
    setLivekitUrl(null);
    setState({ isConnected: false, isMuted: false, isCameraOn: true, error: null, participants: [] });
  };

  const toggleMic = () => setState((prev) => ({ ...prev, isMuted: !prev.isMuted }));
  const toggleCamera = () => setState((prev) => ({ ...prev, isCameraOn: !prev.isCameraOn }));

  return (
    <MeetingContext.Provider value={{ state, joinRoom, leaveRoom, toggleMic, toggleCamera, localVideoRef, livekitToken, livekitUrl, chatMessages, sendChat, isSendingChat, _setChatBridge }}>
      {children}
    </MeetingContext.Provider>
  );
}
