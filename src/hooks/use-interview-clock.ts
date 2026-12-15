import { useEffect, useState } from "react";

export function useInterviewClock(sessionId: string, active: boolean) {
  const [clock, setClock] = useState<{ id: string; seconds: number } | null>(null);
  useEffect(() => {
    if (!active) { setClock(null); return; }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function sync() {
      try {
        const response = await fetch("/api/session/clock", {
          method: "POST", body: JSON.stringify(sessionId), signal: controller.signal,
          headers: { "Content-Type": "application/json" },
        });
        if (!response.ok) throw new Error();
        const { ms } = await response.json();
        if (controller.signal.aborted) return;
        if (!Number.isFinite(ms) || ms < 0) throw new Error("Invalid interview deadline");
        const end = performance.now() + ms;
        const tick = () => {
          const left = Math.max(0, Math.ceil((end - performance.now()) / 1000));
          setClock(previous => previous?.id === sessionId && previous.seconds === left ? previous : { id: sessionId, seconds: left });
          if (left) timer = setTimeout(tick, 250);
        };
        tick();
      } catch {
        if (!controller.signal.aborted) timer = setTimeout(sync, 2000);
      }
    }
    void sync();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [active, sessionId]);
  return active && clock?.id === sessionId ? clock.seconds : null;
}
