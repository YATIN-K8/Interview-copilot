"use client";
import { tileMoveHandler } from "@/lib/tile-move";
import {   useEffect, useState, useRef } from "react";
import { useMeeting, ChatMessage } from "./MeetingProvider";
import { type TrackReference,
  LiveKitRoom,
  VideoTrack,
  useTracks,
  useLocalParticipant,
  useChat,
  RoomAudioRenderer,
} from "@livekit/components-react";
import { Track, LocalParticipant } from "livekit-client";
import { VideoOff, Users, Pin, PinOff } from "lucide-react";
import { WebRtcAudioDiarizer } from "./WebRtcAudioDiarizer";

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
    _setChatBridge({
      messages: mapped,
      send: async (m: string) => {
        await send(m);
      },
      isSending,
    });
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

  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!dragging) return;
    const mm = (e: PointerEvent) =>
      setDragOffset({
        x: dragStart.current.ox + (e.clientX - dragStart.current.x),
        y: dragStart.current.oy + (e.clientY - dragStart.current.y),
      });
    const mu = () => setDragging(false);
    window.addEventListener("pointermove", mm);
    window.addEventListener("pointerup", mu); window.addEventListener("pointercancel", mu);
    return () => {
      window.removeEventListener("pointermove", mm);
      window.removeEventListener("pointerup", mu); window.removeEventListener("pointercancel", mu);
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
          color: "hsl(var(--muted-foreground))",
          background: "hsl(var(--background))",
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

  function pinButton(id: string, isUnpin: boolean) {
    return (
      <button
        className="pin-button" aria-label={pinnedId === id ? "Unpin participant" : "Pin participant"}
        aria-keyshortcuts={isUnpin ? "ArrowLeft ArrowRight ArrowUp ArrowDown Home" : undefined}
        title={isUnpin ? "Move with arrow keys, reset with Home" : undefined}
        onKeyDown={isUnpin ? tileMoveHandler(setDragOffset) : undefined}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          setPinnedId(pinnedId === id ? null : id);
        }}
      >
        {pinnedId === id ? <PinOff size={14} /> : <Pin size={14} />}
      </button>
    );
  }

  const gridStyle: React.CSSProperties = {
    flex: 1,
    display: "grid",
    gridTemplateColumns: single ? "1fr" : "repeat(2,1fr)",
    gridTemplateRows: total > 2 ? "repeat(2,1fr)" : "1fr",
    gap: 2,
    background: "hsl(var(--background))",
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
            onPointerDown={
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
              background: "hsl(var(--card))",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 0,
              transform: isUnpin
                ? `translate(${dragOffset.x}px,${dragOffset.y}px)`
                : "none",
              touchAction: isUnpin ? "none" : undefined,
              cursor: isUnpin ? (dragging ? "grabbing" : "grab") : "default",
            }}
          >
            {hasTrack ? (
              <VideoTrack
                trackRef={{ ...tr, publication: pub } as TrackReference}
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
            {pinButton(id, isUnpin)}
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
            onPointerDown={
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
              background: "hsl(var(--card))",
              overflow: "hidden",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              minHeight: 0,
              transform: isUnpin
                ? `translate(${dragOffset.x}px,${dragOffset.y}px)`
                : "none",
              touchAction: isUnpin ? "none" : undefined,
              cursor: isUnpin ? (dragging ? "grabbing" : "grab") : "default",
            }}
          >
            {hasTrack && (
              <VideoTrack
                trackRef={tr as TrackReference}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "contain",
                }}
              />
            )}
            <div className="ws-meeting-label">{p?.name || "Screen Share"}</div>
            {pinButton(id, isUnpin)}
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
                background: "hsl(var(--background))",
                position: "relative",
              }
            : gridStyle
        }
      >
        {allTiles.map((t) => t.content)}
      </div>
      {/* Render remote audio automatically */}
      <RoomAudioRenderer />
    </>
  );
}

export default function MeetingPanel({ transcribe = true }: { transcribe?: boolean }) {
  const { state, livekitToken, livekitUrl, addTranscriptSegment, setActiveSpeaker } = useMeeting();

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
          {transcribe && <WebRtcAudioDiarizer
            onSegment={addTranscriptSegment}
            onActiveSpeakerChange={setActiveSpeaker}
          />}
          <VideoGrid />
        </LiveKitRoom>
      ) : (
        <div role="status" className="ws-meeting-placeholder">{state.error || "Connecting to meeting…"}</div>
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
          <span style={{ fontSize: 10, color: "hsl(var(--muted-foreground))", fontWeight: 500 }}>
            LiveKit
          </span>
        </div>
      )}
    </div>
  );
}
