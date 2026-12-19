"use client";
import { useEffect, useState } from "react";
import { waitForService } from "@/lib/service-readiness";

export function useServiceWarm(service: "judge" | "meet", active = true) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (
      !active ||
      !process.env.NEXT_PUBLIC_ANTIFIRM_ON_DEMAND?.split(",").includes(service)
    )
      return;
    let pending = false,
      last = 0;
    const ctrl = new AbortController();
    async function warm() {
      if (pending || document.hidden || Date.now() - last < 90000) return;
      pending = true;
      last = Date.now();
      const timer = setTimeout(
        () =>
          setMessage(
            service === "judge"
              ? "Starting code runner…"
              : "Preparing interview room…",
          ),
        1400,
      );
      try {
        await waitForService(service);
        if (!ctrl.signal.aborted) setMessage("");
      } catch {
        if (!ctrl.signal.aborted)
          setMessage(service === "judge" ? "Connection delayed. Run again to retry." : "Room startup delayed. Please retry.");
      } finally {
        clearTimeout(timer);
        pending = false;
      }
    }
    void warm();
    window.addEventListener("keydown", warm);
    window.addEventListener("pointerdown", warm);
    document.addEventListener("visibilitychange", warm);
    return () => {
      ctrl.abort();
      window.removeEventListener("keydown", warm);
      window.removeEventListener("pointerdown", warm);
      document.removeEventListener("visibilitychange", warm);
    };
  }, [service, active]);
  return active ? message : "";
}
