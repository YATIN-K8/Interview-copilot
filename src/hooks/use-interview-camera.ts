"use client";

import { getStoredCameraStream, setStoredCameraStream } from "@/lib/media-stream-store";
import { useCallback, useEffect, useRef, useState } from "react";

export function useInterviewCamera() {
  const owned = useRef<MediaStream | null>(null);
  const pendingStream = useRef<MediaStream | null>(null);
  const cancelWait = useRef<(() => void) | null>(null);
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
      cancelWait.current?.();
      cancelWait.current = null;
      pendingStream.current?.getTracks().forEach((track) => track.stop());
      pendingStream.current = null;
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
      pendingStream.current = next;
      const track = next.getVideoTracks()[0];
      // Some cameras return a live but muted track until the first frame arrives.
      if (track?.readyState === "live" && track.muted) {
        await new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            track.removeEventListener("unmute", finish);
            track.removeEventListener("ended", finish);
            if (cancelWait.current === finish) cancelWait.current = null;
            resolve();
          };
          cancelWait.current = finish;
          const timeout = setTimeout(finish, 5000);
          track.addEventListener("unmute", finish);
          track.addEventListener("ended", finish);
        });
      }
      if (!mounted.current || !track || track.readyState !== "live" || !track.enabled || track.muted) {
        next.getTracks().forEach((item) => item.stop());
        if (pendingStream.current === next) pendingStream.current = null;
        if (mounted.current) setError("A working camera is required. Check your camera and try again.");
        return false;
      }

      owned.current = next;
      if (pendingStream.current === next) pendingStream.current = null;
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
      pendingStream.current?.getTracks().forEach((track) => track.stop());
      pendingStream.current = null;
      if (mounted.current) setError("Camera access is required. Allow it in your browser and try again.");
      return false;
    } finally {
      pending.current = false;
      if (mounted.current) setRequesting(false);
    }
  }, [isLive]);

  // Recover a dropped device once per outage. Persistent failures require a user retry.
  const recoveryAttempted = useRef(false);
  useEffect(() => {
    if (live) {
      const stable = setTimeout(() => { recoveryAttempted.current = false; }, 5000);
      return () => clearTimeout(stable);
    }
    if (!stream || requesting || recoveryAttempted.current) return;
    const retry = setTimeout(async () => {
      if (!mounted.current || isLive() || document.hidden) return;
      const permission = await navigator.permissions?.query({ name: "camera" as PermissionName }).catch(() => null);
      if (!mounted.current || permission?.state !== "granted" || owned.current !== stream || isLive()) return;
      recoveryAttempted.current = true;
      void enable();
    }, 1200);
    return () => clearTimeout(retry);
  }, [stream, live, requesting, enable, isLive]);

  return { stream, live, requesting, error, enable, isLive };
}
