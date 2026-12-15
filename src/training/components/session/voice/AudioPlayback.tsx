"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Pause, Volume2 } from "lucide-react";

interface AudioPlaybackProps {
  src: string;
  speed?: number;
  autoPlay?: boolean;
  /** When this flips to true, play immediately (used for chaining evaluation→question). */
  triggerPlay?: boolean;
  onEnded?: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function AudioPlayback({
  src,
  speed = 1,
  autoPlay = true,
  triggerPlay = false,
  onEnded,
}: AudioPlaybackProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  // Load src and optionally auto-play on mount
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !src) return;

    setCurrentTime(0);
    setDuration(0);
    audio.src = src;

    const onLoadedMetadata = () => setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEndedHandler = () => {
      setIsPlaying(false);
      setCurrentTime(0);
      onEnded?.();
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("durationchange", onLoadedMetadata);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEndedHandler);

    if (autoPlay) {
      audio.play().catch(() => {
        // Auto-play blocked by browser — user must click manually
      });
    }

    return () => {
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("durationchange", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEndedHandler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed, src]);

  // Reactive play trigger — used for chaining (evaluation ends → question plays)
  useEffect(() => {
    const audio = audioRef.current;
    if (triggerPlay && audio && src) {
      audio.play().catch(() => {});
    }
  }, [triggerPlay, src]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
    } else {
      audio.play().catch(() => {});
    }
  };

  return (
    <div className="mt-2 flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2">
      {/* Hidden audio element */}
      <audio ref={audioRef} preload="auto" className="hidden" />

      <Volume2 className="h-3.5 w-3.5 shrink-0 text-link" />

      <button
        onClick={togglePlay}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary transition hover:bg-primary/25"
        title={isPlaying ? "Pause" : "Play"}
      >
        {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
      </button>

      <input
        type="range"
        aria-label="Seek recording"
        aria-valuetext={formatDuration(currentTime)}
        min={0}
        max={duration || 0}
        step={0.1}
        disabled={!duration}
        value={currentTime}
        onChange={(event) => {
          const audio = audioRef.current;
          if (!audio || !duration) return;
          audio.currentTime = event.currentTarget.valueAsNumber;
          setCurrentTime(audio.currentTime);
        }}
        className="h-1 min-w-0 flex-1 cursor-pointer accent-primary"
      />

      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
        {formatDuration(currentTime)}/{formatDuration(duration)}
      </span>
    </div>
  );
}
