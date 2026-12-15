"use client";

/**
 * CandidateJoin — Standalone page for candidates to join their interview.
 * Route: /interview/join/[candidateId]
 * Native LiveKit WebRTC — ZERO iframes.
 */

import { tileMoveHandler } from "@/lib/tile-move";
import { AntifirmWordmark } from "@/components/ui/antifirm-logo";
import {   useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import { apiClient } from "@/lib/interviewer-client";
import {
  Mic, Video, VideoOff, MicOff, Loader2, PhoneOff,
  MessageSquare, Send, X, User, Pin, PinOff, MonitorUp,
} from "lucide-react";
import { type TrackReference,
  LiveKitRoom, VideoTrack, AudioTrack, useTracks, useLocalParticipant, useChat,
} from "@livekit/components-react";
import { type LocalTrackPublication, Track } from "livekit-client";

/* ─── Video Grid ─── */
function CandidateVideoGrid() {
  const { localParticipant } = useLocalParticipant();
  const tracks = useTracks([
    { source: Track.Source.Camera, withPlaceholder: true },
    { source: Track.Source.Microphone, withPlaceholder: false },
    { source: Track.Source.ScreenShare, withPlaceholder: false },
  ], { onlySubscribed: false });

  const cameraTracks = tracks.filter((t) => t.source === Track.Source.Camera);
  const audioTracks = tracks.filter((t) => t.source === Track.Source.Microphone && t.participant?.identity !== localParticipant?.identity);
  const screenShareTracks = tracks.filter((t) => t.source === Track.Source.ScreenShare);
  const isSingle = cameraTracks.length === 1 && screenShareTracks.length === 0;
  const totalTracks = cameraTracks.length + screenShareTracks.length;

  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const dragStart = useRef({ x: 0, y: 0, offsetX: 0, offsetY: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    dragStart.current = { x: e.clientX, y: e.clientY, offsetX: dragOffset.x, offsetY: dragOffset.y };
  };

  useEffect(() => {
    if (!isDragging) return;
    const handlePointerMove = (e: PointerEvent) => setDragOffset({ x: dragStart.current.offsetX + (e.clientX - dragStart.current.x), y: dragStart.current.offsetY + (e.clientY - dragStart.current.y) });
    const handlePointerUp = () => setIsDragging(false);
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp); window.addEventListener("pointercancel", handlePointerUp);
    return () => { window.removeEventListener("pointermove", handlePointerMove); window.removeEventListener("pointerup", handlePointerUp); window.removeEventListener("pointercancel", handlePointerUp); };
  }, [isDragging]);

  const actualPinnedId = pinnedId || (totalTracks > 1 ? (screenShareTracks[0]?.participant?.identity || cameraTracks.find((t) => t.participant?.identity !== localParticipant?.identity)?.participant?.identity || null) : null);

  const gridStyle: React.CSSProperties = { flex: 1, display: "grid", gridTemplateColumns: isSingle ? "1fr" : "repeat(2, 1fr)", gridTemplateRows: totalTracks > 2 ? "repeat(2, 1fr)" : "1fr", gap: 2, background: "hsl(var(--background))", overflow: "hidden", minHeight: 0 };

  const renderTile = (id: string, isPinned: boolean, isUnpinned: boolean | null | string, children: React.ReactNode, label: string, onPin: () => void) => (
    <div
      key={id}
      onPointerDown={isUnpinned ? handlePointerDown : undefined}
      style={{ position: actualPinnedId ? "absolute" : "relative", background: "hsl(var(--card))", overflow: "hidden", display: "flex", alignItems: "center", justifyContent: "center", minHeight: 0, ...(isPinned ? { inset: 0 } : isUnpinned ? { width: 220, height: 160, right: 16, bottom: 16, borderRadius: 12, zIndex: 10, border: "1px solid hsl(var(--foreground) / 0.1)", transform: `translate(${dragOffset.x}px, ${dragOffset.y}px)`, cursor: isDragging ? "grabbing" : "grab" } : {}) }}
    >
      {children}
      <div style={{ position: "absolute", bottom: 6, left: 8, fontSize: 11, color: "hsl(var(--foreground))", background: "rgba(0,0,0,0.6)", padding: "2px 6px", borderRadius: 4 }}>{label}</div>
      <button onPointerDown={(e) => e.stopPropagation()} aria-label={isPinned ? "Unpin participant" : "Pin participant"}
              aria-keyshortcuts={isUnpinned ? "ArrowLeft ArrowRight ArrowUp ArrowDown Home" : undefined}
              title={isUnpinned ? "Move with arrow keys, reset with Home" : undefined}
              onKeyDown={isUnpinned ? tileMoveHandler(setDragOffset) : undefined} onClick={(e) => { e.stopPropagation(); onPin(); }} style={{ position: "absolute", top: 6, right: 6, background: "rgba(0,0,0,0.5)", border: "none", color: "hsl(var(--muted-foreground))", cursor: "pointer", width: 24, height: 24, borderRadius: 6, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {isPinned ? <PinOff size={12} /> : <Pin size={12} />}
      </button>
    </div>
  );

  return (
    <>
      <div className={`ws-meeting-grid ${actualPinnedId ? "has-pinned" : ""}`} style={actualPinnedId ? { display: "block", overflow: "hidden", flex: 1, background: "hsl(var(--background))", position: "relative" } : gridStyle}>
        {cameraTracks.map((trackRef) => {
          const p = trackRef.participant;
          const isLocal = p?.identity === localParticipant?.identity;
          const actualPublication = isLocal && localParticipant ? localParticipant.getTrackPublication(Track.Source.Camera) : trackRef.publication;
          const hasTrack = !!actualPublication?.track;
          const id = p?.identity || "unknown";
          const isPinned = actualPinnedId === id;
          const isUnpinned = actualPinnedId && !isPinned;
          return renderTile(id, isPinned, isUnpinned, hasTrack ? (
            <VideoTrack trackRef={{ ...trackRef, publication: actualPublication } as TrackReference} style={{ width: "100%", height: "100%", objectFit: "cover", transform: isLocal ? "scaleX(-1)" : undefined }} />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", gap: 8, color: "hsl(var(--muted-foreground))" }}>
              <div style={{ width: 64, height: 64, borderRadius: "50%", background: "hsl(var(--foreground) / 0.04)", border: "1px solid hsl(var(--foreground) / 0.08)", display: "flex", alignItems: "center", justifyContent: "center", color: "hsl(var(--muted-foreground))", fontSize: 26, fontWeight: 700 }}>
                {(p?.name || p?.identity || "?").charAt(0).toUpperCase()}
              </div>
              <div style={{ fontSize: 13, color: "hsl(var(--foreground))", fontWeight: 500 }}>{p?.name || "Participant"}</div>
              <div style={{ fontSize: 11, display: "flex", alignItems: "center", gap: 4 }}><VideoOff size={12} /> Camera off</div>
            </div>
          ), isLocal ? `${p?.name || "You"} (You)` : (p?.name || "Interviewer"), () => setPinnedId(pinnedId === id ? null : id));
        })}
        {screenShareTracks.map((trackRef) => {
          const p = trackRef.participant;
          const id = `screen-${p?.identity || "unknown"}`;
          const isPinned = actualPinnedId === id || actualPinnedId === p?.identity;
          const isUnpinned = actualPinnedId && !isPinned;
          return renderTile(id, isPinned, isUnpinned, trackRef.publication?.track ? <VideoTrack trackRef={trackRef as TrackReference} style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : null, p?.name || "Screen Share", () => setPinnedId(pinnedId === id ? null : id));
        })}
      </div>
      {audioTracks.map((trackRef) => trackRef.publication?.track ? <AudioTrack key={trackRef.participant?.identity} trackRef={trackRef as TrackReference} /> : null)}
    </>
  );
}

/* ─── Chat ─── */
function CandidateChat({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { chatMessages, send, isSending } = useChat();
  const [msg, setMsg] = useState("");
  const [width, setWidth] = useState(320);
  const isResizing = useRef(false);

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => { if (!isResizing.current) return; setWidth(Math.max(300, Math.min(window.innerWidth - e.clientX, window.innerWidth * 0.35))); };
    const handlePointerUp = () => { isResizing.current = false; };
    window.addEventListener("pointermove", handlePointerMove); window.addEventListener("pointerup", handlePointerUp); window.addEventListener("pointercancel", handlePointerUp);
    return () => { window.removeEventListener("pointermove", handlePointerMove); window.removeEventListener("pointerup", handlePointerUp); window.removeEventListener("pointercancel", handlePointerUp); };
  }, []);

  const handleSend = async () => { if (!msg.trim() || isSending) return; try { await send(msg); setMsg(""); } catch (e) { console.error(e); } };

  return (
    <div style={{ width, background: "hsl(var(--card))", borderLeft: "1px solid hsl(var(--border))", display: isOpen ? "flex" : "none", flexDirection: "column", height: "100%", flexShrink: 0, position: "relative" }}>
      <div role="separator" aria-label="Resize side panel" aria-orientation="vertical"
          aria-valuenow={width} aria-valuemin={300} aria-valuemax={Math.max(width, typeof window === "undefined" ? width : Math.floor(window.innerWidth * 0.35))}
          tabIndex={0} onKeyDown={event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
            event.preventDefault()
            const delta = event.key === "ArrowLeft" ? 16 : -16
            setWidth(previous => Math.max(300, Math.min(Math.max(previous, window.innerWidth * 0.35), previous + delta)))
          }} onPointerDown={(e) => { isResizing.current = true; e.preventDefault(); }} style={{ position: "absolute", top: 0, bottom: 0, left: -4, width: 8, touchAction: "none", cursor: "col-resize", zIndex: 10 }} />
      <div style={{ padding: 16, borderBottom: "1px solid hsl(var(--border))", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ fontWeight: 600, fontSize: 14, color: "hsl(var(--foreground))", display: "flex", alignItems: "center", gap: 6 }}><MessageSquare size={16} /> Meeting Chat</div>
        <button onClick={onClose} style={{ background: "none", border: "none", color: "hsl(var(--muted-foreground))", cursor: "pointer" }}><X size={18} /></button>
      </div>
      <div style={{ flex: 1, overflowY: "auto", padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
        {chatMessages.length === 0 ? (
          <div style={{ margin: "auto", color: "hsl(var(--muted-foreground))", fontSize: 13, textAlign: "center" }}>No messages yet. Say hi!</div>
        ) : chatMessages.map((c, i) => {
          const isLocal = c.from?.isLocal;
          return (
            <div key={i} style={{ display: "flex", gap: 10, flexDirection: isLocal ? "row-reverse" : "row" }}>
              <div style={{ width: 28, height: 28, borderRadius: "50%", background: isLocal ? "hsl(var(--royal))" : "hsl(var(--royal-icon) / 0.3)", display: "flex", alignItems: "center", justifyContent: "center", color: isLocal ? "#fff" : "hsl(var(--foreground))", flexShrink: 0, marginTop: 2 }}><User size={14} /></div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: isLocal ? "flex-end" : "flex-start", maxWidth: "75%" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "hsl(var(--foreground))" }}>{isLocal ? "You" : (c.from?.name || "Unknown")}</span>
                  <span style={{ fontSize: 10, color: "hsl(var(--muted-foreground))" }}>{new Date(c.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                </div>
                <div style={{ background: isLocal ? "hsl(var(--royal))" : "hsl(var(--royal-icon) / 0.3)", color: isLocal ? "#fff" : "hsl(var(--foreground))", padding: "8px 12px", borderRadius: 12, fontSize: 13, lineHeight: 1.4, wordBreak: "break-word" }}>{c.message}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ padding: "12px 16px", borderTop: "1px solid hsl(var(--border))" }}>
        <div style={{ display: "flex", background: "hsl(var(--muted))", borderRadius: 24, padding: "4px 4px 4px 16px", alignItems: "center", border: "1px solid hsl(var(--border))" }}>
          <input type="text" placeholder="Send a message..." value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleSend()} style={{ flex: 1, background: "none", border: "none", color: "hsl(var(--foreground))", fontSize: 13, outline: "none" }} />
          <button onClick={handleSend} disabled={isSending || !msg.trim()} style={{ background: msg.trim() ? "hsl(var(--royal))" : "transparent", border: "none", color: msg.trim() ? "white" : "hsl(var(--muted-foreground))", cursor: msg.trim() ? "pointer" : "default", width: 32, height: 32, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.2s" }}>
            <Send size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Controls ─── */
function CandidateControls({ onLeave, chatOpen, setChatOpen }: { onLeave: () => void; chatOpen: boolean; setChatOpen: (v: boolean) => void }) {
  const { localParticipant } = useLocalParticipant();
  const [micOn, setMicOn] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);

  useEffect(() => {
    if (!localParticipant) return;
    const handler = (track: LocalTrackPublication) => { if (track.source === "screen_share") setScreenOn(false); };
    localParticipant.on("localTrackUnpublished", handler);
    return () => { localParticipant.off("localTrackUnpublished", handler); };
  }, [localParticipant]);

  const toggleMic = () => { const next = !micOn; localParticipant.setMicrophoneEnabled(next).catch(console.error); setMicOn(next); };
  const toggleCam = () => { const next = !camOn; localParticipant.setCameraEnabled(next).catch(console.error); setCamOn(next); };
  const toggleScreen = async () => {
    try { const next = !screenOn; await localParticipant.setScreenShareEnabled(next, { resolution: { width: 1920, height: 1080, frameRate: 30 } }, { videoEncoding: { maxBitrate: 5000000, maxFramerate: 30 } }); setScreenOn(next); } catch { setScreenOn(false); }
  };

  const btnStyle = (active: boolean, danger = false): React.CSSProperties => ({ width: 44, height: 44, borderRadius: "50%", border: "none", cursor: "pointer", background: active ? (danger ? "rgba(239,68,68,0.2)" : "hsl(var(--foreground) / 0.08)") : "rgba(239,68,68,0.2)", color: active ? (danger ? "#f87171" : "hsl(var(--foreground))") : "#f87171", display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.2s" });

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, padding: "14px 24px", borderTop: "1px solid hsl(var(--foreground) / 0.06)", background: "hsl(var(--foreground) / 0.02)", flexShrink: 0 }}>
      <button onClick={toggleMic} style={btnStyle(micOn)}>{micOn ? <Mic size={18} /> : <MicOff size={18} />}</button>
      <button onClick={toggleCam} style={btnStyle(camOn)}>{camOn ? <Video size={18} /> : <VideoOff size={18} />}</button>
      <button onClick={toggleScreen} style={{ ...btnStyle(true), background: screenOn ? "rgba(16,185,129,0.2)" : "hsl(var(--foreground) / 0.08)", color: screenOn ? "#10b981" : "hsl(var(--foreground))" }}><MonitorUp size={18} /></button>
      <button onClick={() => setChatOpen(!chatOpen)} style={{ ...btnStyle(true), background: chatOpen ? "hsl(var(--royal-icon) / 0.2)" : "hsl(var(--foreground) / 0.08)", color: chatOpen ? "hsl(var(--link))" : "hsl(var(--foreground))" }}><MessageSquare size={18} /></button>
      <button onClick={onLeave} style={{ width: 52, height: 52, borderRadius: "50%", border: "none", cursor: "pointer", background: "#ef4444", color: "white", display: "flex", alignItems: "center", justifyContent: "center" }}><PhoneOff size={20} /></button>
    </div>
  );
}

/* ─── Main Page ─── */
export default function CandidateJoinPage() {
  const params = useParams<{ candidateId: string }>();
  const candidateId = params?.candidateId;
  const [status, setStatus] = useState<"ready" | "loading" | "joined" | "error" | "left">("ready");
  const [candidateName, setCandidateName] = useState("Leo");
  const [livekitToken, setLivekitToken] = useState<string | null>(null);
  const [livekitUrl, setLivekitUrl] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);

  const handleJoin = async () => {
    if (!candidateName.trim() || !candidateId) return;
    setStatus("loading");
    try {
      const { token, livekit_url } = await apiClient.getMeetingToken(candidateId, candidateName.trim(), false);
      setLivekitToken(token); setLivekitUrl(livekit_url); setStatus("joined");
    } catch (e) { console.error(e); setStatus("error"); }
  };

  const handleLeave = () => { setLivekitToken(null); setLivekitUrl(null); setStatus("left"); };

  return (
    <div style={{ width: "100vw", height: "100vh", background: "hsl(var(--background))", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 24px", borderBottom: "1px solid hsl(var(--foreground) / 0.06)", background: "hsl(var(--foreground) / 0.02)", flexShrink: 0 }}>
        <div>
          <AntifirmWordmark />
          <div style={{ fontSize: 11, color: "hsl(var(--muted-foreground))" }}>Secure video session</div>
        </div>
        {status === "joined" && (
          <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, padding: "3px 10px", background: "rgba(16,185,129,0.1)", border: "1px solid rgba(16,185,129,0.2)", borderRadius: 20 }}>
            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "#10b981", animation: "status-pulse 2s ease-in-out infinite" }} />
            <span style={{ fontSize: 11, color: "#10b981", fontWeight: 500 }}>Connected</span>
          </div>
        )}
      </div>

      {status === "joined" && livekitToken && livekitUrl ? (
        <LiveKitRoom serverUrl={livekitUrl} token={livekitToken} connect={true} video={false} audio={false} style={{ display: "flex", flexDirection: "column", flex: 1, background: "hsl(var(--background))", minHeight: 0 }}>
          <div style={{ display: "flex", flex: 1, minHeight: 0, overflow: "hidden" }}>
            <CandidateVideoGrid />
            <CandidateChat isOpen={chatOpen} onClose={() => setChatOpen(false)} />
          </div>
          <CandidateControls onLeave={handleLeave} chatOpen={chatOpen} setChatOpen={setChatOpen} />
        </LiveKitRoom>
      ) : status === "left" ? (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ textAlign: "center", color: "hsl(var(--muted-foreground))" }}>
            <div style={{ fontSize: 48, marginBottom: 16, opacity: 0.3 }}>👋</div>
            <div style={{ fontSize: 18, fontWeight: 600, color: "hsl(var(--foreground))", marginBottom: 8 }}>Interview ended</div>
            <div style={{ fontSize: 13 }}>Thank you for your time. You can close this tab.</div>
          </div>
        </div>
      ) : (
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <div style={{ width: 420, padding: 40, background: "hsl(var(--foreground) / 0.03)", border: "1px solid hsl(var(--foreground) / 0.06)", borderRadius: 16, textAlign: "center" }}>
            <div style={{ width: 64, height: 64, borderRadius: "50%", margin: "0 auto 20px", background: "linear-gradient(135deg, hsl(var(--royal)), hsl(var(--royal-edge)))", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Video size={28} color="white" />
            </div>
            <h1 style={{ fontSize: 22, fontWeight: 700, color: "hsl(var(--foreground))", marginBottom: 8 }}>Join Interview</h1>
            <p style={{ fontSize: 13, color: "hsl(var(--muted-foreground))", marginBottom: 28, lineHeight: 1.5 }}>Enter your name to join the video interview session.<br />Make sure your camera and microphone are enabled.</p>
            {status === "loading" && <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: "hsl(var(--link))" }}><Loader2 size={18} style={{ animation: "spin 1s linear infinite" }} /><span style={{ fontSize: 13 }}>Connecting...</span></div>}
            {status === "error" && <div style={{ color: "#ef4444", fontSize: 13, marginBottom: 16 }}>Failed to connect. Please refresh and try again.</div>}
            {(status === "ready" || status === "error") && (
              <>
                <input type="text" placeholder="Your full name" value={candidateName} onChange={(e) => setCandidateName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleJoin()} aria-label="Your full name" style={{ width: "100%", padding: "12px 16px", fontSize: 14, background: "hsl(var(--foreground) / 0.04)", border: "1px solid hsl(var(--foreground) / 0.1)", borderRadius: 10, color: "hsl(var(--foreground))", outline: "none", marginBottom: 16, boxSizing: "border-box" }} />
                <button onClick={handleJoin} disabled={!candidateName.trim()} style={{ width: "100%", padding: "12px 0", fontSize: 14, fontWeight: 700, background: candidateName.trim() ? "linear-gradient(135deg, hsl(var(--royal)), hsl(var(--royal-edge)))" : "hsl(var(--foreground) / 0.05)", color: candidateName.trim() ? "white" : "hsl(var(--muted-foreground))", border: "none", borderRadius: 10, cursor: candidateName.trim() ? "pointer" : "not-allowed", transition: "all 0.2s", display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                  <Mic size={16} /> Join Meeting
                </button>
                <div style={{ marginTop: 20, display: "flex", justifyContent: "center", gap: 16, fontSize: 11, color: "hsl(var(--muted-foreground))" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}><div style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e" }} /> Encrypted</span>
                  <span style={{ display: "flex", alignItems: "center", gap: 4 }}><div style={{ width: 6, height: 6, borderRadius: "50%", background: "#22c55e" }} /> No iframes</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes status-pulse { 0%, 100% { opacity: 1; box-shadow: 0 0 0 0 rgba(16,185,129,0.4); } 50% { opacity: 0.7; box-shadow: 0 0 0 4px rgba(16,185,129,0); } }
      `}</style>
    </div>
  );
}
