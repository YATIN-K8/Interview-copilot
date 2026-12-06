"use client";

import React, { useEffect, useRef } from "react";

export type OrbState = "idle" | "listening" | "thinking" | "speaking";

interface VoiceNeuralOrbProps {
  state: OrbState;
  audioLevel?: number; // 0.0 to 1.0 from real mic/audio
  size?: number; // in pixels
  className?: string;
  label?: string;
}

export function VoiceNeuralOrb({
  state,
  audioLevel = 0,
  size = 180,
  className = "",
  label,
}: VoiceNeuralOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const phaseRef = useRef<number>(0);
  const smoothedLevelRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Support Retina displays
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const center = size / 2;
    const baseRadius = size * 0.28;

    const render = () => {
      ctx.clearRect(0, 0, size, size);

      // Smooth audio level
      smoothedLevelRef.current += (audioLevel - smoothedLevelRef.current) * 0.15;
      const effectiveLevel = Math.max(0.04, smoothedLevelRef.current);

      phaseRef.current += state === "thinking" ? 0.08 : state === "speaking" ? 0.05 : 0.025;
      const phase = phaseRef.current;

      // ── Layer 1: Ambient Outer Glow ──
      const glowGrad = ctx.createRadialGradient(center, center, baseRadius * 0.5, center, center, size * 0.48);
      if (state === "speaking") {
        glowGrad.addColorStop(0, "rgba(99, 102, 241, 0.35)");
        glowGrad.addColorStop(0.5, "rgba(62, 113, 241, 0.15)");
        glowGrad.addColorStop(1, "rgba(99, 102, 241, 0)");
      } else if (state === "listening") {
        glowGrad.addColorStop(0, "rgba(16, 185, 129, 0.3)");
        glowGrad.addColorStop(0.5, "rgba(52, 211, 153, 0.12)");
        glowGrad.addColorStop(1, "rgba(16, 185, 129, 0)");
      } else if (state === "thinking") {
        glowGrad.addColorStop(0, "rgba(245, 158, 11, 0.35)");
        glowGrad.addColorStop(0.5, "rgba(234, 88, 12, 0.15)");
        glowGrad.addColorStop(1, "rgba(245, 158, 11, 0)");
      } else {
        glowGrad.addColorStop(0, "rgba(160, 154, 247, 0.2)");
        glowGrad.addColorStop(0.6, "rgba(124, 111, 239, 0.06)");
        glowGrad.addColorStop(1, "rgba(124, 111, 239, 0)");
      }

      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(center, center, size * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // ── Layer 2: Deforming Organic Mesh Rings ──
      const ringCount = state === "thinking" ? 4 : 3;
      for (let r = 0; r < ringCount; r++) {
        ctx.beginPath();
        const rOffset = (r * Math.PI) / 3;
        const ringRadius = baseRadius * (0.85 + r * 0.12);

        for (let angle = 0; angle <= Math.PI * 2; angle += 0.08) {
          let distortion = 0;
          if (state === "speaking") {
            distortion = Math.sin(angle * 5 + phase * 2 + rOffset) * (effectiveLevel * 22) +
                         Math.cos(angle * 3 - phase) * 6;
          } else if (state === "listening") {
            distortion = Math.sin(angle * 4 + phase + rOffset) * (effectiveLevel * 26);
          } else if (state === "thinking") {
            distortion = Math.sin(angle * 6 + phase * 3) * 8 + Math.cos(angle * 2 - phase * 2) * 5;
          } else {
            distortion = Math.sin(angle * 3 + phase + rOffset) * 4;
          }

          const currentR = ringRadius + distortion;
          const x = center + Math.cos(angle) * currentR;
          const y = center + Math.sin(angle) * currentR;

          if (angle === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        ctx.closePath();
        ctx.lineWidth = 1.5;
        if (state === "speaking") {
          ctx.strokeStyle = `rgba(62, 113, 241, ${0.45 - r * 0.1})`;
        } else if (state === "listening") {
          ctx.strokeStyle = `rgba(52, 211, 153, ${0.5 - r * 0.12})`;
        } else if (state === "thinking") {
          ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 - r * 0.1})`;
        } else {
          ctx.strokeStyle = `rgba(160, 154, 247, ${0.35 - r * 0.08})`;
        }
        ctx.stroke();
      }

      // ── Layer 3: Central Core Orb ──
      const coreGrad = ctx.createRadialGradient(
        center - baseRadius * 0.3,
        center - baseRadius * 0.3,
        baseRadius * 0.1,
        center,
        center,
        baseRadius * (1 + effectiveLevel * 0.25)
      );

      if (state === "speaking") {
        coreGrad.addColorStop(0, "#84a6fc");
        coreGrad.addColorStop(0.4, "#818cf8");
        coreGrad.addColorStop(0.8, "#4673e5");
        coreGrad.addColorStop(1, "#2e4681");
      } else if (state === "listening") {
        coreGrad.addColorStop(0, "#6ee7b7");
        coreGrad.addColorStop(0.4, "#10b981");
        coreGrad.addColorStop(0.8, "#047857");
        coreGrad.addColorStop(1, "#064e3b");
      } else if (state === "thinking") {
        coreGrad.addColorStop(0, "#fde68a");
        coreGrad.addColorStop(0.4, "#f59e0b");
        coreGrad.addColorStop(0.8, "#d97706");
        coreGrad.addColorStop(1, "#7c2d12");
      } else {
        coreGrad.addColorStop(0, "#b5c9fd");
        coreGrad.addColorStop(0.4, "#5c88f6");
        coreGrad.addColorStop(0.8, "#285ad9");
        coreGrad.addColorStop(1, "#1d3f95");
      }

      ctx.beginPath();
      ctx.arc(center, center, baseRadius * (1 + effectiveLevel * 0.2), 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.shadowColor = state === "listening" ? "#10b981" : state === "thinking" ? "#f59e0b" : "#5c88f6";
      ctx.shadowBlur = 18 + effectiveLevel * 20;
      ctx.fill();
      ctx.shadowBlur = 0; // reset

      // Specular highlight spot
      ctx.beginPath();
      ctx.arc(center - baseRadius * 0.32, center - baseRadius * 0.32, baseRadius * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
      ctx.fill();

      animFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    };
  }, [state, audioLevel, size]);

  return (
    <div className={`flex flex-col items-center justify-center gap-3 select-none ${className}`}>
      <div className="relative" style={{ width: size, height: size }}>
        <canvas
          ref={canvasRef}
          style={{ width: size, height: size }}
          className="transition-transform duration-300 ease-out"
        />
      </div>
      {label && (
        <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/10 text-xs font-medium tracking-wide">
          <span
            className={`w-2 h-2 rounded-full ${
              state === "speaking"
                ? "bg-blue-400 animate-pulse"
                : state === "listening"
                ? "bg-emerald-400 animate-ping"
                : state === "thinking"
                ? "bg-amber-400 animate-spin"
                : "bg-slate-400"
            }`}
          />
          <span className="text-slate-200 capitalize">{label}</span>
        </div>
      )}
    </div>
  );
}
