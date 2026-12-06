"use client";

import { useEffect, useRef, useState } from "react";
import { VoiceNeuralOrb, type OrbState } from "@/components/voice/VoiceNeuralOrb";
import { type LucideIcon, Mic, Brain, Volume2, Moon, Sliders, Activity, Cpu } from "lucide-react";

export default function TestNeuralOrbPage() {
  const [state, setState] = useState<OrbState>("speaking");
  const [audioLevel, setAudioLevel] = useState<number>(0.65);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);

  const states: { id: OrbState; label: string; icon: LucideIcon; color: string }[] = [
    { id: "idle", label: "Standby", icon: Moon, color: "from-slate-400 to-blue-400" },
    { id: "listening", label: "Listening", icon: Mic, color: "from-emerald-400 to-teal-400" },
    { id: "thinking", label: "Thinking", icon: Brain, color: "from-sky-400 to-blue-500" },
    { id: "speaking", label: "Speaking", icon: Volume2, color: "from-[#9ab4f7] to-[#ec4899]" },
  ];

  // Ambient aura colors depending on state
  const stateGradients: Record<OrbState, string> = {
    idle: "from-blue-600/15 via-blue-600/10 to-transparent",
    listening: "from-emerald-500/20 via-teal-500/10 to-transparent",
    thinking: "from-blue-600/20 via-cyan-500/10 to-transparent",
    speaking: "from-[#9ab4f7]/25 via-blue-600/15 to-transparent",
  };

  // Oscillating secondary acoustic wave renderer
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId: number;
    let phase = 0;

    const render = () => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const isSpeakingOrListening = state === "speaking" || state === "listening";
      const amp = isSpeakingOrListening ? (0.2 + audioLevel * 0.8) * (h * 0.35) : h * 0.08;

      ctx.beginPath();
      ctx.lineWidth = 2.5;

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      if (state === "listening") {
        grad.addColorStop(0, "rgba(52, 211, 153, 0)");
        grad.addColorStop(0.5, "rgba(52, 211, 153, 0.9)");
        grad.addColorStop(1, "rgba(52, 211, 153, 0)");
      } else if (state === "thinking") {
        grad.addColorStop(0, "rgba(56, 189, 248, 0)");
        grad.addColorStop(0.5, "rgba(56, 189, 248, 0.9)");
        grad.addColorStop(1, "rgba(56, 189, 248, 0)");
      } else if (state === "speaking") {
        grad.addColorStop(0, "rgba(160, 154, 247, 0)");
        grad.addColorStop(0.5, "rgba(236, 72, 153, 0.9)");
        grad.addColorStop(1, "rgba(160, 154, 247, 0)");
      } else {
        grad.addColorStop(0, "rgba(148, 163, 184, 0)");
        grad.addColorStop(0.5, "rgba(148, 163, 184, 0.4)");
        grad.addColorStop(1, "rgba(148, 163, 184, 0)");
      }

      ctx.strokeStyle = grad;

      for (let x = 0; x < w; x++) {
        const norm = (x / w) * Math.PI * 2;
        const envelope = Math.sin(norm / 2);
        const y =
          h / 2 +
          Math.sin(norm * 3 + phase) * amp * envelope +
          Math.cos(norm * 5 - phase * 1.5) * (amp * 0.4) * envelope;

        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      phase += state === "speaking" ? 0.08 : state === "listening" ? 0.05 : 0.02;
      animId = requestAnimationFrame(render);
    };

    render();

    return () => cancelAnimationFrame(animId);
  }, [state, audioLevel]);

  return (
    <div className="relative min-h-screen bg-[#07090e] text-[#f1f5f9] flex flex-col justify-between items-center px-4 sm:px-6 py-6 overflow-hidden font-sans selection:bg-[#6f93ef]/30">
      {/* Dynamic Ambient Mesh Atmosphere */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden transition-colors duration-700">
        <div
          className={`absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[900px] h-[600px] bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] ${stateGradients[state]} blur-[130px] rounded-full transition-all duration-700`}
        />
        <div className="absolute -bottom-[10%] -left-[10%] w-[500px] h-[500px] bg-[radial-gradient(circle,_var(--tw-gradient-stops))] from-[#6f93ef]/15 via-transparent to-transparent blur-[120px] rounded-full" />
        {/* Subtle cybernetic dot grid */}
        <div
          className="absolute inset-0 opacity-[0.14]"
          style={{
            backgroundImage: "radial-gradient(rgba(255, 255, 255, 0.35) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
      </div>

      {/* Header */}
      <header className="w-full max-w-5xl flex items-center justify-between pb-4 border-b border-white/[0.08] z-10">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#9ab4f7] via-[#6f93ef] to-[#638bf1] flex items-center justify-center shadow-lg shadow-[#6f93ef]/30 ring-1 ring-white/20">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">Neural Voice Engine</h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                v2.4 Active
              </span>
            </div>
            <p className="text-xs text-slate-400 font-medium">Acoustic Canvas Renderer · AI Interviewer Avatar</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/[0.05] border border-white/10 text-xs font-semibold text-slate-300">
          <Activity className="w-3.5 h-3.5 text-[#9ab4f7]" />
          <span>Interactive Testbed</span>
        </div>
      </header>

      {/* Main Studio Card */}
      <main className="w-full max-w-4xl my-auto flex flex-col items-center gap-6 z-10 py-6">
        <div className="w-full rounded-3xl bg-[#0f1422]/75 backdrop-blur-2xl border border-white/15 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)] p-8 sm:p-10 flex flex-col items-center gap-6 ring-1 ring-white/10">
          {/* Top Telemetry Row */}
          <div className="w-full flex items-center justify-between text-xs text-slate-400 pb-4 border-b border-white/10">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-semibold text-slate-200">Engine Online</span>
              </span>
              <span>48 kHz Float32</span>
            </div>
            <div className="flex items-center gap-4 font-mono text-[11px]">
              <span>Latency: &lt;180ms</span>
              <span className="text-[#9ab4f7]">Whisper + Groq Turbo</span>
            </div>
          </div>

          {/* Core Orb Stage */}
          <div className="relative py-4 flex flex-col items-center justify-center">
            {/* Back Glow */}
            <div
              className={`absolute w-52 h-52 rounded-full blur-3xl opacity-60 transition-colors duration-500 ${
                state === "listening"
                  ? "bg-emerald-400"
                  : state === "thinking"
                  ? "bg-sky-400"
                  : state === "speaking"
                  ? "bg-[#9ab4f7]"
                  : "bg-blue-500"
              }`}
            />

            <VoiceNeuralOrb
              state={state}
              audioLevel={audioLevel}
              size={210}
              label={`State: ${state.toUpperCase()}`}
            />
          </div>

          {/* Acoustic Waveform Canvas */}
          <div className="w-full max-w-lg h-14 relative flex items-center justify-center">
            <canvas
              ref={waveCanvasRef}
              width={500}
              height={56}
              className="w-full h-full"
            />
          </div>

          {/* State Selector Buttons */}
          <div className="w-full max-w-xl grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
            {states.map((s) => {
              const Icon = s.icon;
              const isActive = state === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setState(s.id)}
                  className={`py-3 px-3.5 rounded-2xl text-xs font-bold transition-all duration-200 flex items-center justify-center gap-2 border ${
                    isActive
                      ? "bg-gradient-to-r from-[#9ab4f7] to-[#6f93ef] text-white border-white/20 shadow-lg shadow-[#6f93ef]/30 scale-[1.02]"
                      : "bg-white/[0.03] hover:bg-white/[0.08] text-slate-300 border-white/10"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{s.label}</span>
                </button>
              );
            })}
          </div>

          {/* Audio Reactivity Slider */}
          <div className="w-full max-w-xl p-4 rounded-2xl bg-black/40 border border-white/10 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
              <label htmlFor="simulated-gain-slider" className="flex items-center gap-1.5 cursor-pointer">
                <Sliders className="w-3.5 h-3.5 text-[#9ab4f7]" />
                Simulated Audio Gain
              </label>
              <span className="font-mono text-emerald-400">{Math.round(audioLevel * 100)}%</span>
            </div>
            <input
              id="simulated-gain-slider"
              aria-label="Simulated Audio Gain"
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={audioLevel}
              onChange={(e) => setAudioLevel(parseFloat(e.target.value))}
              className="w-full accent-[#6f93ef] h-1.5 bg-white/10 rounded-lg cursor-pointer"
            />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-5xl flex items-center justify-between pt-4 border-t border-white/[0.08] text-xs text-slate-500 z-10">
        <div>Neural Voice Interface · Real-time Canvas Rendering</div>
        <div>Used across Automated Voice and Human-in-the-Loop Assessments</div>
      </footer>
    </div>
  );
}
