"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Volume2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  User,
  Headphones,
} from "lucide-react";

interface PreFlightGreenRoomProps {
  initialCandidateName?: string;
  onJoin: (settings: {
    candidateName: string;
    cameraId?: string;
    micId?: string;
    cameraEnabled: boolean;
    micEnabled: boolean;
  }) => void;
  joining?: boolean;
  roomTitle?: string;
}

export function PreFlightGreenRoom({
  initialCandidateName = "",
  onJoin,
  joining = false,
  roomTitle = "Technical Interview",
}: PreFlightGreenRoomProps) {
  const [candidateName, setCandidateName] = useState(initialCandidateName);
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<string>("");
  const [selectedMic, setSelectedMic] = useState<string>("");

  const [cameraOn, setCameraOn] = useState<boolean>(true);
  const [micOn, setMicOn] = useState<boolean>(true);
  const [isMirrored, setIsMirrored] = useState<boolean>(true);

  const [hasActiveVideoStream, setHasActiveVideoStream] = useState<boolean>(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [hasTestedSpeaker, setHasTestedSpeaker] = useState<boolean>(false);
  const [speakerTesting, setSpeakerTesting] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);

  // Initialize devices on mount
  useEffect(() => {
    let active = true;

    async function initDevices() {
      try {
        const initialStream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });

        if (!active) {
          initialStream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = initialStream;
        const videoTracks = initialStream.getVideoTracks();
        setHasActiveVideoStream(videoTracks.length > 0 && videoTracks[0].readyState === "live");

        if (videoRef.current) {
          videoRef.current.srcObject = initialStream;
        }

        setupAudioMonitor(initialStream);

        // Hardware enumeration
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevs = devices.filter((d) => d.kind === "videoinput");
        const audioDevs = devices.filter((d) => d.kind === "audioinput");

        setCameras(videoDevs);
        setMics(audioDevs);

        if (videoDevs.length > 0) setSelectedCamera(videoDevs[0].deviceId);
        if (audioDevs.length > 0) setSelectedMic(audioDevs[0].deviceId);
      } catch (err) {
        console.warn("Device access note:", err);
        setHasActiveVideoStream(false);
        setError(
          "Camera or microphone access is restricted. You can still test your audio, set your name, and join when ready."
        );
      }
    }

    initDevices();

    return () => {
      active = false;
      cleanupStream();
    };
  }, []);

  const cleanupStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      try {
        audioCtxRef.current.close();
      } catch {}
      audioCtxRef.current = null;
    }
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
    }
  };

  const setupAudioMonitor = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext || AudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const buffer = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!audioCtxRef.current || audioCtxRef.current.state === "closed") return;
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
          sum += buffer[i];
        }
        const avg = sum / buffer.length;
        const normalized = Math.min(100, Math.round((avg / 128) * 100));
        setMicLevel(normalized);
        animFrameRef.current = requestAnimationFrame(tick);
      };

      tick();
    } catch (e) {
      console.warn("Audio meter setup skipped:", e);
    }
  };

  const switchDevice = async (camId?: string, micId?: string) => {
    cleanupStream();
    try {
      const constraints: MediaStreamConstraints = {
        video: cameraOn
          ? camId
            ? { deviceId: { exact: camId } }
            : true
          : false,
        audio: micOn
          ? micId
            ? { deviceId: { exact: micId } }
            : true
          : false,
      };

      if (cameraOn || micOn) {
        const newStream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = newStream;
        const videoTracks = newStream.getVideoTracks();
        setHasActiveVideoStream(cameraOn && videoTracks.length > 0 && videoTracks[0].readyState === "live");

        if (videoRef.current && cameraOn) {
          videoRef.current.srcObject = newStream;
        }

        if (micOn) {
          setupAudioMonitor(newStream);
        } else {
          setMicLevel(0);
        }
      } else {
        setHasActiveVideoStream(false);
        setMicLevel(0);
      }
      setError("");
    } catch (e) {
      console.error("Switch device error:", e);
      setHasActiveVideoStream(false);
      setError("Unable to access the selected device.");
    }
  };

  const testSpeaker = () => {
    try {
      setSpeakerTesting(true);
      const AudioCtx = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext || AudioContext;
      const ctx = new AudioCtx();

      const playTone = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(0.01, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + start + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + duration);
      };

      playTone(523.25, 0, 0.35); // C5
      playTone(659.25, 0.18, 0.45); // E5
      playTone(783.99, 0.36, 0.6); // G5

      setTimeout(() => {
        setSpeakerTesting(false);
        setHasTestedSpeaker(true);
      }, 700);
    } catch (e) {
      console.error("Speaker test error:", e);
      setSpeakerTesting(false);
    }
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidateName.trim()) {
      setError("Please enter your name to join the interview.");
      return;
    }
    cleanupStream();
    onJoin({
      candidateName: candidateName.trim(),
      cameraId: selectedCamera,
      micId: selectedMic,
      cameraEnabled: cameraOn,
      micEnabled: micOn,
    });
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return (name.trim()[0] || "U").toUpperCase();
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground flex flex-col justify-between items-center px-4 sm:px-6 py-6 overflow-hidden font-sans selection:bg-[#6f93ef]/30">
      {/* Dynamic Background Atmosphere - Rich Gradient Mesh */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-[25%] left-1/2 -translate-x-1/2 w-[1100px] h-[650px] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-[#6f93ef]/25 via-[#3b82f6]/10 to-transparent blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-[radial-gradient(circle,_var(--tw-gradient-stops))] from-[#10b981]/15 via-transparent to-transparent blur-[100px] rounded-full" />
        <div className="absolute top-[30%] right-[-10%] w-[600px] h-[600px] bg-[radial-gradient(circle,_var(--tw-gradient-stops))] from-[#638bf1]/15 via-transparent to-transparent blur-[120px] rounded-full" />
        {/* Subtle cybernetic dot grid */}
        <div
          className="absolute inset-0 opacity-[0.15]"
          style={{
            backgroundImage: "radial-gradient(rgba(255, 255, 255, 0.4) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
      </div>

      {/* Top Header */}
      <header className="w-full max-w-6xl flex items-center justify-between pb-4 border-b border-white/[0.08] z-10">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#9ab4f7] via-[#6f93ef] to-[#638bf1] flex items-center justify-center shadow-lg shadow-[#6f93ef]/30 ring-1 ring-white/20">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">Antifirm</h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-muted text-muted-foreground border border-border">
                HD Studio
              </span>
            </div>
            <p className="text-xs text-muted-foreground font-medium">{roomTitle} · Pre-Flight Equipment Check</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-semibold shadow-sm shadow-emerald-500/10">
            <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Green Room Active</span>
          </div>
        </div>
      </header>

      {/* Main Studio Console */}
      <main className="w-full max-w-6xl my-auto grid grid-cols-1 lg:grid-cols-12 gap-8 z-10 py-6 items-center">
        {/* Left Column: Camera Preview Studio Stage (7 Cols) */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-gradient-to-b from-[#111625] to-[#0a0d16] border border-border shadow-[0_20px_60px_-15px_rgba(0,0,0,0.8)] flex items-center justify-center group ring-1 ring-border">
            {cameraOn && hasActiveVideoStream ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  transform: isMirrored ? "scaleX(-1)" : "none",
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                }}
              />
            ) : (
              /* Rich Studio Portrait Standby State (Never a black box!) */
              <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center select-none overflow-hidden">
                {/* Ambient backlighting */}
                <div className="absolute inset-0 bg-gradient-to-t from-[#6f93ef]/10 via-transparent to-transparent pointer-events-none" />
                <div className="w-32 h-32 rounded-full bg-gradient-to-tr from-[#6f93ef]/30 to-[#38bdf8]/20 blur-2xl absolute" />

                {/* Animated Initials Avatar */}
                <div className="relative z-10 flex flex-col items-center gap-4">
                  <div className="relative">
                    <div className="w-24 h-24 rounded-3xl bg-gradient-to-br from-[#1e2640] to-[#141a2e] border-2 border-border shadow-2xl flex items-center justify-center text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-br from-white via-slate-200 to-blue-300 ring-4 ring-[#6f93ef]/20">
                      {getInitials(candidateName)}
                    </div>
                    <div className="absolute -bottom-1 -right-1 p-1.5 rounded-xl bg-slate-900 border border-border text-muted-foreground">
                      <CameraOff className="w-4 h-4 text-amber-400" />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-white tracking-wide">
                      {candidateName.trim() || "Candidate Video Preview"}
                    </div>
                    <p className="text-xs text-muted-foreground max-w-xs">
                      {cameraOn
                        ? "Connecting to local video stream..."
                        : "Camera is muted. You can preview or join with audio only."}
                    </p>
                  </div>

                  {!hasActiveVideoStream && (
                    <button
                      type="button"
                      onClick={() => switchDevice(selectedCamera, selectedMic)}
                      className="mt-1 px-4 py-2 rounded-xl bg-muted hover:bg-muted border border-border text-xs font-semibold text-foreground transition-all flex items-center gap-2 shadow-md hover:scale-[1.02]"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#9ab4f7]" />
                      <span>Retry Camera Connection</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Top HD Studio Badge Overlay */}
            <div className="absolute top-4 left-4 flex items-center gap-2 px-3 py-1 rounded-full bg-card backdrop-blur-md border border-border text-[11px] font-medium text-muted-foreground">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>{hasActiveVideoStream ? "Live 1080p HD" : "Standby Mode"}</span>
            </div>

            {/* In-Video Overlay Stage Controls */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-card backdrop-blur-xl px-5 py-2.5 rounded-full border border-border shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  const next = !cameraOn;
                  setCameraOn(next);
                  switchDevice(selectedCamera, selectedMic);
                }}
                className={`p-3 rounded-full transition-all duration-200 ${
                  cameraOn
                    ? "bg-muted text-foreground hover:bg-muted hover:scale-105"
                    : "bg-red-500/20 text-red-400 border border-red-500/40 hover:bg-red-500/30"
                }`}
                title={cameraOn ? "Turn Camera Off" : "Turn Camera On"}
              >
                {cameraOn ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  const next = !micOn;
                  setMicOn(next);
                  switchDevice(selectedCamera, selectedMic);
                }}
                className={`p-3 rounded-full transition-all duration-200 ${
                  micOn
                    ? "bg-muted text-foreground hover:bg-muted hover:scale-105"
                    : "bg-red-500/20 text-red-400 border border-red-500/40 hover:bg-red-500/30"
                }`}
                title={micOn ? "Mute Microphone" : "Unmute Microphone"}
              >
                {micOn ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              </button>

              <div className="w-px h-5 bg-muted" />

              <button
                type="button"
                onClick={() => setIsMirrored(!isMirrored)}
                className={`p-3 rounded-full transition-all duration-200 ${
                  isMirrored
                    ? "bg-[#6f93ef]/25 text-[#9ab4f7] border border-[#6f93ef]/40"
                    : "bg-muted text-muted-foreground hover:bg-muted"
                }`}
                title="Toggle Mirror Feed"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Real-time LED VU Meter Bar */}
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-card backdrop-blur-md border border-border shadow-sm">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground min-w-[70px]">
              <Mic className={`w-3.5 h-3.5 ${micLevel > 15 ? "text-emerald-400 animate-pulse" : "text-muted-foreground"}`} />
              <span>Mic Gain</span>
            </div>

            <div className="flex-1 flex items-center gap-1.5 h-3 px-2 bg-muted rounded-full border border-border">
              {Array.from({ length: 20 }).map((_, i) => {
                const threshold = (i + 1) * 5;
                const active = micLevel >= threshold && micOn;
                let color = "bg-emerald-400";
                if (i >= 14) color = "bg-amber-400";
                if (i >= 18) color = "bg-rose-500";

                return (
                  <div
                    key={i}
                    className={`flex-1 h-1.5 rounded-full transition-all duration-75 ${
                      active ? `${color} shadow-[0_0_8px_currentColor]` : "bg-muted"
                    }`}
                  />
                );
              })}
            </div>

            <span className="text-[11px] font-mono text-muted-foreground w-8 text-right">
              {micOn ? `${micLevel}%` : "Muted"}
            </span>
          </div>
        </div>

        {/* Right Column: Pre-Flight Configuration Panel (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col gap-5 p-7 rounded-3xl bg-card backdrop-blur-2xl border border-border shadow-[0_20px_50px_rgba(0,0,0,0.5)] ring-1 ring-border">
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-white tracking-tight">Ready to step in?</h2>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Verify your equipment diagnostics and enter your display name to start the technical interview.
            </p>
          </div>

          {error && (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300 animate-in fade-in duration-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="leading-snug">{error}</div>
            </div>
          )}

          <form onSubmit={handleJoin} className="space-y-4">
            {/* Candidate Display Name */}
            <div>
              <label htmlFor="candidate-name-input" className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5">
                Your Full Name
              </label>
              <div className="relative">
                <input
                  id="candidate-name-input"
                  type="text"
                  required
                  placeholder="e.g. Alex Mercer"
                  value={candidateName}
                  onChange={(e) => setCandidateName(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl bg-muted border border-border text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#6f93ef] focus:ring-2 focus:ring-[#6f93ef]/20 transition-all font-medium"
                />
                <User className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
              </div>
            </div>

            {/* Hardware Device Pickers */}
            <div className="space-y-3 pt-1">
              <div>
                <label htmlFor="camera-device-select" className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#9ab4f7]" />
                  <span>Camera Device</span>
                </label>
                <select
                  id="camera-device-select"
                  aria-label="Camera Device"
                  value={selectedCamera}
                  onChange={(e) => {
                    setSelectedCamera(e.target.value);
                    switchDevice(e.target.value, selectedMic);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-muted border border-border text-xs text-muted-foreground focus:outline-none focus:border-[#6f93ef] transition-colors"
                >
                  {cameras.length === 0 ? (
                    <option value="">Default System Camera</option>
                  ) : (
                    cameras.map((c) => (
                      <option key={c.deviceId} value={c.deviceId} className="bg-card text-card-foreground">
                        {c.label || `Camera (${c.deviceId.slice(0, 8)})`}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="mic-device-select" className="block text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-[#9ab4f7]" />
                  <span>Microphone Device</span>
                </label>
                <select
                  id="mic-device-select"
                  aria-label="Microphone Device"
                  value={selectedMic}
                  onChange={(e) => {
                    setSelectedMic(e.target.value);
                    switchDevice(selectedCamera, e.target.value);
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-muted border border-border text-xs text-muted-foreground focus:outline-none focus:border-[#6f93ef] transition-colors"
                >
                  {mics.length === 0 ? (
                    <option value="">Default System Microphone</option>
                  ) : (
                    mics.map((m) => (
                      <option key={m.deviceId} value={m.deviceId} className="bg-card text-card-foreground">
                        {m.label || `Microphone (${m.deviceId.slice(0, 8)})`}
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* Harmonic Speaker Sound Check Tile */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-muted border border-border hover:border-border transition-all">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#6f93ef]/20 text-[#9ab4f7] flex items-center justify-center">
                  <Headphones className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white">Speaker Diagnostic</div>
                  <div className="text-[11px] text-muted-foreground">Play chime to verify audio output</div>
                </div>
              </div>

              <button
                type="button"
                onClick={testSpeaker}
                disabled={speakerTesting}
                className="px-3.5 py-2 rounded-xl bg-muted hover:bg-muted text-foreground text-xs font-semibold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-50"
              >
                {hasTestedSpeaker ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Working</span>
                  </>
                ) : speakerTesting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#9ab4f7]" />
                    <span>Playing...</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5 text-[#9ab4f7]" />
                    <span>Test Audio</span>
                  </>
                )}
              </button>
            </div>

            {/* Submit Join Button */}
            <button
              type="submit"
              disabled={joining || !candidateName.trim()}
              className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-[#9ab4f7] via-[#6f93ef] to-[#638bf1] hover:opacity-95 text-white font-bold text-sm shadow-[0_10px_30px_rgba(124,111,239,0.35)] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed mt-2 hover:scale-[1.01] active:scale-[0.99]"
            >
              {joining ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Connecting to LiveKit Room...</span>
                </>
              ) : (
                <>
                  <span>Join Interview Room</span>
                  <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                </>
              )}
            </button>
          </form>

          {/* Privacy & Security Badge */}
          <div className="flex items-center justify-center gap-2 text-[11px] font-medium text-muted-foreground pt-3 border-t border-white/[0.08]">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>End-to-End Encrypted WebRTC Session</span>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-6xl flex items-center justify-between pt-4 border-t border-white/[0.08] text-xs text-muted-foreground z-10">
        <div>© 2026 Antifirm. Enterprise-grade AI & Human Video Assessment.</div>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> Low Latency
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#9ab4f7]" /> AI Copilot Ready
          </span>
        </div>
      </footer>
    </div>
  );
}
