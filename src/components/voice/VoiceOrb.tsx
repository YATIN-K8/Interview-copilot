"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createOrbRenderer } from "./liquid-orb";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";
type Props = {
  state: OrbState;
  audioLevel: number;
  playbackAnalyser?: RefObject<AnalyserNode | null>;
};

const smokeUrl = "/antifirm-orb-smoke.png";

export function VoiceOrb({ state, audioLevel, playbackAnalyser }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const bars = useRef<HTMLDivElement>(null);
  const input = useRef({ state, audioLevel });
  const [texture, setTexture] = useState<HTMLImageElement | null>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    input.current = { state, audioLevel };
  }, [state, audioLevel]);

  useEffect(() => {
    const image = new Image();
    image.onload = () => setTexture(image);
    image.onerror = () => setFallback(true);
    image.src = smokeUrl;
    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, []);

  useEffect(() => {
    const surface = canvas.current;
    if (!surface || !texture || fallback) return;
    const meter = bars.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let energy = 0;
    let previous = 0;
    let phase = 0;
    let swell = 0;
    let flow = 0.3;
    let speed = 0.56;
    let samples = new Float32Array(1024);
    const read = () => {
      const { state: mode, audioLevel: level } = input.current;
      const meter = playbackAnalyser?.current;
      let target = 0;
      if (!reduced.matches && (mode === "listening" || mode === "speaking")) {
        target = mode === "speaking" && playbackAnalyser ? 0.45 : level;
        if (mode === "speaking" && meter) {
          if (samples.length !== meter.fftSize) samples = new Float32Array(meter.fftSize);
          meter.getFloatTimeDomainData(samples);
          let power = 0;
          for (let i = 0; i < samples.length; i++) power += samples[i] * samples[i];
          target = Math.sqrt(power / samples.length) * 6;
        }
      }
      const now = performance.now();
      const dt = Math.min(60, now - previous);
      previous = now;
      target = Math.max(0, Math.min(1, target || 0));
      energy += (target - energy) * (1 - Math.exp(-dt / (target > energy ? 55 : 150)));
      if (reduced.matches) energy = 0;
      bars.current?.style.setProperty("--voice-level", energy.toFixed(3));
      // Keep the pulse and the speed of the smoke independent. The underlying
      // rhythm also works for practice clips without a playback analyser.
      phase += dt / 1000;
      let expansion = 0;
      let drive = 0.3;
      if (mode === "listening") {
        expansion = 0.38 + 0.25 * Math.sin(3.2 * phase) + 0.37 * energy;
        drive = 0.42 + 0.15 * energy;
      } else if (mode === "speaking") {
        expansion = 0.43 + 0.18 * Math.sin(4.8 * phase) + 0.39 * energy;
        drive = 0.55 + 0.15 * Math.sin(3.6 * phase) + 0.3 * energy;
      } else if (mode === "thinking") {
        expansion = 0.38 + 0.08 * Math.sin(phase * 0.7);
        drive = 0.48 + 0.12 * Math.sin(phase * 1.05);
      }
      const blend = 1 - Math.exp(-dt / 82);
      swell += (expansion - swell) * blend;
      flow += (drive - flow) * blend;
      speed += (1 - 0.9 * (1 - flow) ** 2 - speed) * (1 - Math.exp(-dt / 135));
      return {
        activity: energy,
        animated: !reduced.matches,
        swell: reduced.matches ? 0 : swell,
        flow: reduced.matches ? 0 : flow,
        speed,
      };
    };
    try {
      const renderer = createOrbRenderer(surface, texture, read, () => setFallback(true));
      reduced.addEventListener("change", renderer.requestDraw);
      return () => {
        reduced.removeEventListener("change", renderer.requestDraw);
        meter?.style.removeProperty("--voice-level");
        renderer.dispose();
      };
    } catch {
      meter?.style.removeProperty("--voice-level");
      setFallback(true);
    }
  }, [fallback, playbackAnalyser, texture]);

  const level = state === "listening" || state === "speaking" ? Math.min(1, Math.max(0, audioLevel || 0)) : 0;
  return (
    <div aria-hidden="true" data-voice-orb={state} className="flex shrink-0 flex-col items-center text-primary">
      <div className="relative grid aspect-square w-[min(58vw,29dvh)] place-items-center md:w-[min(18rem,38dvh)]">
        <span className="absolute inset-[14%] rounded-full bg-blue-600/25 blur-2xl" />
        {fallback || !texture ? (
          <span className="absolute inset-[10%] rounded-full bg-[#122451] bg-[length:100%_100%] brightness-150 motion-safe:animate-pulse" style={{ backgroundImage: "url(" + smokeUrl + ")" }} />
        ) : (
          <canvas ref={canvas} className="absolute inset-[6%] size-[88%]" />
        )}
      </div>
      <div ref={bars} className="flex h-6 items-center gap-[3px]">
        {Array.from({ length: 28 }, (_, index) => (
          <span key={index} className="h-6 w-[3px] origin-center rounded-full bg-current opacity-60 motion-safe:transition-transform motion-reduce:!transform-none motion-reduce:!h-1" style={{ transform: `scaleY(calc(.1 + var(--voice-level, ${level}) * ${.35 + .55 * Math.abs(Math.sin(index * 1.4))}))` }} />
        ))}
      </div>
    </div>
  );
}
