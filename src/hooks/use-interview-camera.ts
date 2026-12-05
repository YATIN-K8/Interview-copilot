"use client";

import { getStoredCameraStream, setStoredCameraStream } from "@/lib/media-stream-store";
import { useCallback, useEffect, useRef, useState } from "react";

export function useInterviewCamera() {
  const owned = useRef<MediaStream | null>(null);
  const mounted = useRef(false);
  const pending = useRef(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [live, setLive] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState("");

  const isLive = useCallback(() => {
    const track = owned.current?.getVideoTracks()[0];
    return track?.readyState === "live" && track.enabled && !track.muted;
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      owned.current?.getTracks().forEach((track) => track.stop());
      owned.current = null;
    };
  }, []);

  const enable = useCallback(async () => {
    if (isLive()) return true;
    if (pending.current) return false;
    pending.current = true;
    setRequesting(true);
    setError("");
    owned.current?.getTracks().forEach((track) => track.stop());
    owned.current = null;
    setStream(null);
    setLive(false);

    try {
      const stored = getStoredCameraStream();
      setStoredCameraStream(null);
      const next = stored ?? await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      });
      const track = next.getVideoTracks()[0];
      if (!mounted.current || !track || track.readyState !== "live" || !track.enabled || track.muted) {
        next.getTracks().forEach((item) => item.stop());
        if (mounted.current) setError("A working camera is required. Check your camera and try again.");
        return false;
      }

      owned.current = next;
      const syncTrack = () => {
        if (!mounted.current || owned.current !== next) return;
        const available = isLive();
        setLive(available);
        setError(available ? "" : "Camera disconnected. Enable it to continue the interview.");
      };
      track.addEventListener("mute", syncTrack);
      track.addEventListener("unmute", syncTrack);
      track.addEventListener("ended", syncTrack, { once: true });
      setStream(next);
      syncTrack();
      return true;
    } catch {
      if (mounted.current) setError("Camera access is required. Allow it in your browser and try again.");
      return false;
    } finally {
      pending.current = false;
      if (mounted.current) setRequesting(false);
    }
  }, [isLive]);

  return { stream, live, requesting, error, enable, isLive };
}
