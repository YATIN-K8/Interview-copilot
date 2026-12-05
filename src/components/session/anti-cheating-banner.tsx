"use client";

import type { AntiCheatingViolation } from "@/hooks/use-anti-cheating";
import { useAntiCheating } from "@/hooks/use-anti-cheating";
import { useToast } from "@/hooks/use-toast";
import { trpc } from "@/lib/trpc/client";
import { AlertTriangle } from "lucide-react";
import { useRef, useState } from "react";

interface AntiCheatingGuardProps {
  enabled: boolean;
  sessionId?: string;
  onCancelled: () => void;
  onWarningChange: (open: boolean) => void;
}

export function AntiCheatingGuard({ enabled, sessionId, onCancelled, onWarningChange }: AntiCheatingGuardProps) {
  const { toast } = useToast();
  const { mutateAsync } = trpc.session.reportAntiCheatingViolation.useMutation();
  const [warningOpen, setWarningOpen] = useState(false);
  const [departureCount, setDepartureCount] = useState(0);
  const [pending, setPending] = useState(0);
  const [failedDeparture, setFailedDeparture] = useState<AntiCheatingViolation | null>(null);
  const queue = useRef(Promise.resolve());
  const cancelled = useRef(false);

  function persist(violation: AntiCheatingViolation) {
    if (!sessionId || cancelled.current) return;
    const isDeparture = violation.type === "page_departure";
    if (isDeparture) {
      setWarningOpen(true);
      onWarningChange(true);
      setPending(count => count + 1);
    }
    queue.current = queue.current.then(async () => {
      if (cancelled.current) return;
      const result = await mutateAsync({ sessionId, violation });
      setDepartureCount(result.departures);
      if (isDeparture) setFailedDeparture(null);
      if (result.cancelled) {
        cancelled.current = true;
        onCancelled();
      }
    }).catch(() => {
      if (isDeparture) setFailedDeparture(violation);
    }).finally(() => {
      if (isDeparture) setPending(count => count - 1);
    });
  }

  useAntiCheating({
    enabled,
    onViolation(violation) {
      persist(violation);
      if (violation.type === "paste") {
        toast({ title: "External paste blocked" });
      } else if (violation.type === "multi_screen") {
        toast({ title: "Additional display detected" });
      }
    },
  });

  if (!enabled || !warningOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] grid place-items-center bg-black/60 p-4 backdrop-blur-sm">
      <section role="alertdialog" aria-modal="true" aria-labelledby="integrity-warning" className="w-full max-w-md rounded-xl border bg-background p-6 text-center shadow-xl">
        <AlertTriangle className="mx-auto h-8 w-8 text-destructive" />
        <h2 id="integrity-warning" className="mt-3 text-lg font-semibold">You left the interview window</h2>
        <p className="mt-2 text-sm text-muted-foreground" aria-live="polite">
          {pending > 0
            ? "Recording this departure…"
            : failedDeparture
              ? "The departure could not be recorded. Retry to continue."
              : `Warning ${departureCount} of 2. A third departure ends the interview.`}
        </p>
        <button
          autoFocus
          disabled={pending > 0}
          onClick={() => {
            if (failedDeparture) persist(failedDeparture);
            else {
              setWarningOpen(false);
              onWarningChange(false);
            }
          }}
          className="mt-5 rounded-lg bg-destructive px-4 py-2 text-sm font-medium text-destructive-foreground disabled:opacity-50"
        >
          {failedDeparture ? "Retry" : "Return to interview"}
        </button>
      </section>
    </div>
  );
}
