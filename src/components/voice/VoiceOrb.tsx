"use client";

import type { CSSProperties } from "react";

type OrbState = "idle" | "listening" | "thinking" | "speaking";

// Adapted from Sarmaasis's Caliper UI Voice Orb.
export function VoiceOrb({ state, audioLevel }: { state: OrbState; audioLevel: number }) {
  const level = state === "idle" || state === "thinking" ? 0 : Math.min(1, Math.max(0, audioLevel || 0));

  return (
    <div aria-hidden="true" data-voice-orb={state} className="flex shrink-0 flex-col items-center text-black dark:text-primary">
      <div className="relative grid aspect-square w-[min(58vw,29dvh)] place-items-center md:w-[min(18rem,38dvh)]">
        <span className="absolute inset-[12%] rounded-full bg-current opacity-20 blur-2xl motion-safe:transition-transform" style={{ transform: `scale(${1 + level * .35})` }} />
        <span className="absolute inset-[7%] rounded-full border border-current opacity-15 motion-safe:transition-transform" style={{ transform: `scale(${1 + level * .12})` }} />
        <span className="absolute inset-[15%] rounded-full border border-current opacity-25 motion-safe:transition-transform" style={{ transform: `scale(${1 + level * .18})` }} />
        <span className="relative size-[58%] rounded-full shadow-xl ring-1 ring-current motion-safe:transition-transform dark:bg-gradient-to-br dark:from-blue-400 dark:via-blue-500 dark:to-blue-500 bg-gradient-to-br from-zinc-500 via-zinc-800 to-black" style={{ transform: `scale(${1 + level * .16})` }}>
          <span className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_25%,rgba(255,255,255,0.55),transparent_48%)]" />
        </span>
      </div>
      <div className="flex h-6 items-center gap-[3px]">
        {Array.from({ length: 28 }, (_, index) => (
          <span key={index} className="h-6 w-[3px] origin-center rounded-full bg-current opacity-60 motion-safe:transition-transform" style={{ transform: `scaleY(${.1 + level * (.35 + .55 * Math.abs(Math.sin(index * 1.4)))})` } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}
