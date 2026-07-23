"use client";
import { useEffect, useState, useRef } from "react";
import { useMeeting, ChatMessage } from "./MeetingProvider";
import {
  LiveKitRoom,
  VideoTrack,
  AudioTrack,
  useTracks,
  useLocalParticipant,
  useChat,
  RoomAudioRenderer,
} from "@livekit/components-react";
import { Track, LocalParticipant } from "livekit-client";
import { Video, VideoOff, Users, Pin, PinOff } from "lucide-react";

/**
 * Syncs camera/mic enabled state from MeetingProvider → LiveKit LocalParticipant.
 * Must be rendered inside a <LiveKitRoom> context.
 */
function TrackPublisher() {
  const { localParticipant } = useLocalParticipant();
  const { state } = useMeeting();

  useEffect(() => {
    if (!localParticipant) return;
    (localParticipant as LocalParticipant)
      .setCameraEnabled(state.isCameraOn)
      .catch(console.error);
  }, [localParticipant, state.isCameraOn]);

  useEffect(() => {
    if (!localParticipant) return;
    (localParticipant as LocalParticipant)
      .setMicrophoneEnabled(!state.isMuted)
      .catch(console.error);
  }, [localParticipant, state.isMuted]);

  return null;
}

/**
 * Bridges LiveKit useChat() (inside Room context) → MeetingProvider context
 * so CopilotPanel can read/send messages without needing a Room context.
 */
function ChatBridge() {
  const { chatMessages, send, isSending } = useChat();
  const { _setChatBridge } = useMeeting();

  useEffect(() => {
    // Map LiveKit ReceivedChatMessage → our ChatMessage shape
    const mapped: ChatMessage[] = chatMessages.map((m) => ({
      id: `${m.timestamp}-${m.from?.identity ?? "?"}`,
      message: m.message,
      from: { name: m.from?.name ?? m.from?.identity ?? "Unknown", isLocal: !!m.from?.isLocal },
      timestamp: m.timestamp,
    }));
    // Wrap send so its return type matches (m: string) => Promise<void>
    const wrappedSend = async (m: string): Promise<void> => { await send(m); };
    _setChatBridge({ messages: mapped, send: wrappedSend, isSending });
  }, [chatMessages, send, isSending, _setChatBridge]);

  return null;
}

/**
 * Renders all camera / screen-share tiles.
 * Must be rendered inside a <LiveKitRoom> context.
 */
function VideoGrid() {
  const { localParticipant } = useLocalParticipant();
  const { state } = useMeeting();

  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
      { source: Track.Source.Microphone, withPlaceholder: false },
    ],
    { onlySubscribed: false },
  );

  const cameraTracks = tracks.filter((t) => t.source === Track.Source.Camera);
  const screenTracks = tracks.filter(
    (t) => t.source === Track.Source.ScreenShare,
  );
  const audioTracks = tracks.filter(
    (t) =>
      t.source === Track.Source.Microphone &&
      t.participant?.identity !== localParticipant?.identity,
  );

  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const mm = (e: MouseEvent) =>
      setDragOffset({
        x: dragStart.current.ox + (e.clientX - dragStart.current.x),
        y: dragStart.current.oy + (e.clientY - dragStart.current.y),
      });
    const mu = () => setDragging(false);
    window.addEventListener("mousemove", mm);
    window.addEventListener("mouseup", mu);
    return () => {
      window.removeEventListener("mousemove", mm);
      window.removeEventListener("mouseup", mu);
    };
  }, [dragging]);

  if (cameraTracks.length === 0) {
    return (
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          gap: 8,
          color: "#64748b",
          background: "#09090b",
        }}
      >
        <Users size={32} style={{ opacity: 0.3 }} />
        <div style={{ fontSize: 13 }}>Connecting camera…</div>
      </div>
    );
  }

  const total = cameraTracks.length + screenTracks.length;
  const single = cameraTracks.length === 1 && screenTracks.length === 0;
  const actualPin =
    pinnedId ||
    (total > 1
      ? screenTracks[0]?.participant?.identity ||
        cameraTracks.find(
          (t) => t.participant?.identity !== localParticipant?.identity,
        )?.participant?.identity ||
        null
      : null);

  const gridStyle: React.CSSProperties = {
    flex: 1,
    display: "grid",
    gridTemplateColumns: single ? "1fr" : "repeat(2,1fr)",
    gridTemplateRows: total > 2 ? "repeat(2,1fr)" : "1fr",
    gap: 2,
    background: "#09090b",
    overflow: "hidden",
    minHeight: 0,
  };

  const allTiles = [
    ...cameraTracks.map((tr) => {
      const p = tr.participant;
      const isLocal = p?.identity === localParticipant?.identity;
      const pub =
        isLocal && localParticipant
          ? localParticipant.getTrackPublication(Track.Source.Camera)
          : tr.publication;
      const hasTrack = isLocal
        ? state.isCameraOn && !!pub?.track
        : !!pub?.track;
      const id = p?.identity || "unknown";
      const isPinned = actualPin === id;
      const isUnpin = !!actualPin && !isPinned;

      return {
        id,
        content: (
          <div
            key={id}
            className={`ws-meeting-tile ${isPinned ? "pinned" : isUnpin ? "unpinned" : ""}`}
            onMouseDown={
              isUnpin
                ? (e) => {
                    setDragging(true);
                    dragStart.current = {
                      x: e.clientX,
                      y: e.clientY,
                      ox: dragOffset.x,
                      oy: dragOffset.y,
                    };
                  }
                : undefined
            }
            style={{
              position: actualPin ? "absolute" : "relative",
              background: "#111113",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 0,
              transform: isUnpin
                ? `translate(${dragOffset.x}px,${dragOffset.y}px)`
                : "none",
              cursor: isUnpin ? (dragging ? "grabbing" : "grab") : "default",
            }}
          >
            {hasTrack ? (
              <VideoTrack
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                trackRef={{ ...tr, publication: pub } as any}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: isLocal ? "rotateY(180deg)" : "none",
                }}
              />
            ) : (
              <div className="ws-meeting-placeholder">
                <div className="ws-meeting-avatar">
                  {(p?.name || "?").charAt(0).toUpperCase()}
                </div>
                <div className="ws-meeting-name">{p?.name || "Participant"}</div>
                <div
                  className="ws-meeting-status"
                  style={{ display: "flex", alignItems: "center", gap: 4 }}
                >
                  <VideoOff size={12} />
                  {isLocal ? "Camera off" : "Connecting…"}
                </div>
              </div>
            )}
            <div className="ws-meeting-label">
              {isLocal
                ? `${p?.name || "You"} (You)`
                : p?.name || "Participant"}
            </div>
            <button
              className="pin-button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setPinnedId(pinnedId === id ? null : id);
              }}
            >
              {pinnedId === id ? <PinOff size={14} /> : <Pin size={14} />}
            </button>
          </div>
        ),
      };
    }),
    ...screenTracks.map((tr) => {
      const p = tr.participant;
      const id = `screen-${p?.identity || "unknown"}`;
      const hasTrack = !!tr.publication?.track;
      const isPinned = actualPin === id || actualPin === p?.identity;
      const isUnpin = !!actualPin && !isPinned;

      return {
        id,
        content: (
          <div
            key={id}
            className={`ws-meeting-tile ${isPinned ? "pinned" : isUnpin ? "unpinned" : ""}`}
            onMouseDown={
              isUnpin
                ? (e) => {
                    setDragging(true);
                    dragStart.current = {
                      x: e.clientX,
                      y: e.clientY,
                      ox: dragOffset.x,
                      oy: dragOffset.y,
                    };
                  }
                : undefined
            }
            style={{
              position: actualPin ? "absolute" : "relative",
              background: "#111113",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 0,
              transform: isUnpin
                ? `translate(${dragOffset.x}px,${dragOffset.y}px)`
                : "none",
              cursor: isUnpin ? (dragging ? "grabbing" : "grab") : "default",
            }}
          >
            {hasTrack && (
              <VideoTrack
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                trackRef={tr as any}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                }}
              />
            )}
            <div className="ws-meeting-label">{p?.name || "Screen Share"}</div>
            <button
              className="pin-button"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                setPinnedId(pinnedId === id ? null : id);
              }}
            >
              {pinnedId === id ? <PinOff size={14} /> : <Pin size={14} />}
            </button>
          </div>
        ),
      };
    }),
  ];

  return (
    <>
      <div
        className={`ws-meeting-grid ${actualPin ? "has-pinned" : ""}`}
        style={
          actualPin
            ? {
                display: "block",
                overflow: "hidden",
                flex: 1,
                background: "#09090b",
                position: "relative",
              }
            : gridStyle
        }
      >
        {allTiles.map((t) => t.content)}
      </div>
      {/* Render remote audio automatically */}
      <RoomAudioRenderer />
      {audioTracks.map((tr) =>
        tr.publication?.track ? (
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          <AudioTrack key={tr.participant?.identity} trackRef={tr as any} />
        ) : null,
      )}
    </>
  );
}

/** Loading/error placeholder when not connected. */
function DisconnectedPlaceholder() {
  const { state } = useMeeting();
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        color: "#64748b",
        gap: 10,
        background: "#09090b",
      }}
    >
      {state.error ? (
        <>
          <VideoOff size={32} style={{ opacity: 0.3, color: "#ef4444" }} />
          <div style={{ fontSize: 13, color: "#ef4444" }}>{state.error}</div>
        </>
      ) : (
        <>
          <Video size={32} style={{ opacity: 0.2 }} />
          <div style={{ fontSize: 13 }}>Connecting to video…</div>
        </>
      )}
    </div>
  );
}

export default function MeetingPanel() {
  const { state, livekitToken, livekitUrl } = useMeeting();

  const isReady = state.isConnected && !!livekitToken && !!livekitUrl;

  return (
    <div
      className="ws-panel ws-meeting-panel"
      style={{
        position: "relative",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {isReady ? (
        /**
         * Single LiveKitRoom for the interviewer.
         * video / audio props tell the SDK to publish tracks on connect.
         * TrackPublisher then keeps them in sync with MeetingProvider toggle state.
         */
        <LiveKitRoom
          serverUrl={livekitUrl}
          token={livekitToken}
          connect
          video={state.isCameraOn}
          audio={!state.isMuted}
          style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}
        >
          <TrackPublisher />
          <ChatBridge />
          <VideoGrid />
        </LiveKitRoom>
      ) : (
        <DisconnectedPlaceholder />
      )}

      {/* LiveKit connection badge */}
      {isReady && (
        <div
          style={{
            position: "absolute",
            top: 8,
            right: 8,
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "3px 10px",
            background: "rgba(0,0,0,0.6)",
            borderRadius: 4,
            backdropFilter: "blur(8px)",
            zIndex: 5,
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              background: "#10b981",
              animation: "ws-pulse 2s ease-in-out infinite",
            }}
          />
          <span style={{ fontSize: 10, color: "#94a3b8", fontWeight: 500 }}>
            LiveKit
          </span>
        </div>
      )}
    </div>
  );
}
