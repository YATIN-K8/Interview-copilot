"use client";

import { useEffect, useRef, useCallback } from "react";
import { useLocalParticipant, useTracks } from "@livekit/components-react";
import { Track } from "livekit-client";

export interface TranscriptSegment {
  speaker: "interviewer" | "candidate";
  text: string;
  time: string;
  startedAt?: number;
}

interface WebRtcAudioDiarizerProps {
  onSegment: (segment: TranscriptSegment) => void;
  onActiveSpeakerChange?: (speaker: "interviewer" | "candidate" | "idle") => void;
  interviewId?: string;
}

const SILENCE_THRESHOLD_MS = 1250;
const SPEECH_RMS_THRESHOLD = 0.025;
const MIN_SPEECH_DURATION_MS = 400;

export function WebRtcAudioDiarizer({
  onSegment,
  onActiveSpeakerChange,
}: WebRtcAudioDiarizerProps) {
  const { localParticipant } = useLocalParticipant();
  const tracks = useTracks(
    [{ source: Track.Source.Microphone, withPlaceholder: false }],
    { onlySubscribed: false }
  );

  const localAudioTrack = localParticipant?.getTrackPublication(Track.Source.Microphone)?.track;
  const remoteAudioTracks = tracks.filter(
    (t) =>
      t.source === Track.Source.Microphone &&
      t.participant?.identity !== localParticipant?.identity
  );
  const candidateAudioTrack = remoteAudioTracks[0]?.publication?.track;

  // Active speaker state
  const activeSpeakerRef = useRef<"interviewer" | "candidate" | "idle">("idle");

  const setActiveSpeaker = useCallback(
    (speaker: "interviewer" | "candidate" | "idle") => {
      if (activeSpeakerRef.current !== speaker) {
        activeSpeakerRef.current = speaker;
        onActiveSpeakerChange?.(speaker);
      }
    },
    [onActiveSpeakerChange]
  );

  // Set up audio monitor for an individual track
  const setupTrackMonitor = useCallback(
    (
      mediaStreamTrack: MediaStreamTrack | undefined,
      speaker: "interviewer" | "candidate"
    ) => {
      if (!mediaStreamTrack || mediaStreamTrack.readyState === "ended") return () => {};

      let audioCtx: AudioContext | null = null;
      let mediaRecorder: MediaRecorder | null = null;
      let isRecording = false;
      let frame = 0;
      let lastSpeechAt = 0;
      let silenceTimer: NodeJS.Timeout | null = null;

      try {
        const AudioContextClass: typeof AudioContext = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext || AudioContext;
        audioCtx = new AudioContextClass();
        const stream = new MediaStream([mediaStreamTrack]);
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        void audioCtx.resume().catch(console.error);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const checkAudio = () => {
          if (!audioCtx || audioCtx.state === "closed") return;
          analyser.getByteTimeDomainData(dataArray);

          // Calculate RMS
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const norm = (dataArray[i] - 128) / 128;
            sumSquares += norm * norm;
          }
          const rms = Math.sqrt(sumSquares / dataArray.length);

          const now = Date.now();

          if (rms > SPEECH_RMS_THRESHOLD) {
            setActiveSpeaker(speaker);

            lastSpeechAt = now;
            if (!isRecording) {
              try {
                const startedAt = now;
                const chunks: Blob[] = [];
                const mimeType = "audio/webm;codecs=opus";
                const recorder = new MediaRecorder(stream, MediaRecorder.isTypeSupported(mimeType) ? { mimeType } : undefined);
                let hasSpeech = false;
                recorder.ondataavailable = ({ data }) => {
                  if (data.size) chunks.push(data);
                };
                recorder.onstop = async () => {
                  if (!hasSpeech || !chunks.length) return;
                  try {
                    const audio = new Blob(chunks, { type: recorder.mimeType });
                    const form = new FormData();
                    form.append("file", audio, `${speaker}.webm`);
                    const response = await fetch(`/api/interviewer/transcribe?speaker=${speaker}`, {
                      method: "POST",
                      body: form,
                    });
                    if (!response.ok) throw new Error(`Transcription returned ${response.status}`);
                    const { text } = await response.json();
                    if (typeof text === "string" && text.trim()) {
                      onSegment({ speaker, text: text.trim(), startedAt, time: new Date(startedAt).toLocaleTimeString() });
                    }
                  } catch (error) {
                    console.error(`[WebRtcDiarizer] Transcription failed for ${speaker}:`, error);
                  }
                };
                recorder.start();
                mediaRecorder = recorder;
                isRecording = true;

                const stopAfterSilence = () => {
                  const remaining = SILENCE_THRESHOLD_MS - (Date.now() - lastSpeechAt);
                  if (remaining > 0) {
                    silenceTimer = setTimeout(stopAfterSilence, remaining);
                    return;
                  }
                  silenceTimer = null;
                  hasSpeech = lastSpeechAt - startedAt >= MIN_SPEECH_DURATION_MS;
                  isRecording = false;
                  setActiveSpeaker("idle");
                  if (recorder.state !== "inactive") recorder.stop();
                };
                silenceTimer = setTimeout(stopAfterSilence, SILENCE_THRESHOLD_MS);
              } catch (error) {
                console.error(`[WebRtcDiarizer] Failed to start recorder for ${speaker}:`, error);
              }
            }
          }

          frame = requestAnimationFrame(checkAudio);
        };

        frame = requestAnimationFrame(checkAudio);
      } catch (e) {
        console.error(`[WebRtcDiarizer] AudioContext init error for ${speaker}:`, e);
      }

      return () => {
        cancelAnimationFrame(frame);
        if (silenceTimer) clearTimeout(silenceTimer);
        try {
          if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
        } catch {}
        void audioCtx?.close().catch(() => undefined);
      };
    },
    [onSegment, setActiveSpeaker]
  );

  // Monitor local interviewer audio
  useEffect(() => {
    const rawTrack = localAudioTrack?.mediaStreamTrack;
    if (!rawTrack) return;
    const cleanup = setupTrackMonitor(rawTrack, "interviewer");
    return cleanup;
  }, [localAudioTrack, setupTrackMonitor]);

  // Monitor remote candidate audio
  useEffect(() => {
    const rawTrack = candidateAudioTrack?.mediaStreamTrack;
    if (!rawTrack) return;
    const cleanup = setupTrackMonitor(rawTrack, "candidate");
    return cleanup;
  }, [candidateAudioTrack, setupTrackMonitor]);

  return null;
}
