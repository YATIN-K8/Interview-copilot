"use client";

import { useState } from "react";
import { Brain, Mic, Moon, Volume2 } from "lucide-react";
import { VoiceOrb, type OrbState } from "@/components/voice/VoiceOrb";
import { InterviewBrand } from "@/components/ui/antifirm-logo";
import { Button } from "@/components/ui/button";

const modes = [
  { id: "idle", label: "Standby", icon: Moon },
  { id: "listening", label: "Listening", icon: Mic },
  { id: "thinking", label: "Thinking", icon: Brain },
  { id: "speaking", label: "Speaking", icon: Volume2 },
] as const;

export default function TestNeuralOrbPage() {
  const [state, setState] = useState<OrbState>("speaking");
  const [audioLevel, setAudioLevel] = useState(0.65);
  const usesAudio = state === "listening" || state === "speaking";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-background px-4 py-8 text-foreground">
      <InterviewBrand />
      <section className="w-full max-w-xl rounded-2xl border bg-card p-4 sm:p-7">
        <h1 className="text-xl font-semibold tracking-tight">Voice orb preview</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Simulate the AI interview and Practice states without using your microphone.
        </p>
        <div className="flex justify-center py-5">
          <VoiceOrb state={state} audioLevel={audioLevel} />
        </div>
        <div role="group" aria-label="Voice state" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {modes.map(({ id, label, icon: Icon }) => (
            <Button key={id} aria-pressed={state === id} variant={state === id ? "default" : "outline"}
              className="gap-2 px-2" onClick={() => setState(id)}>
              <Icon className="size-4" />{label}
            </Button>
          ))}
        </div>
        <label htmlFor="simulated-gain-slider" className="mt-6 flex justify-between text-sm">
          Simulated audio gain
          <span className="tabular-nums">{usesAudio ? Math.round(audioLevel * 100) + "%" : "Inactive"}</span>
        </label>
        <input id="simulated-gain-slider" aria-label="Simulated Audio Gain" type="range"
          min="0" max="1" step="0.01" value={audioLevel} disabled={!usesAudio}
          onChange={(event) => setAudioLevel(event.target.valueAsNumber)}
          className="mt-3 w-full accent-primary disabled:opacity-40" />
      </section>
    </main>
  );
}
