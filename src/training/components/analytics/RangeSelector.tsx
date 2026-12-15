"use client";

import { useSearchParams } from "next/navigation";
import { useRouter, usePathname } from "@/training/navigation";
import { AnalyticsRange } from "@/training/types/analytics";

export function RangeSelector() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentRange = (searchParams.get("range") as AnalyticsRange) || "10s";

  const ranges: { label: string; value: AnalyticsRange }[] = [
    { label: "5", value: "5s" },
    { label: "10", value: "10s" },
    { label: "20", value: "20s" },
    { label: "All", value: "all" },
  ];

  function setRange(range: AnalyticsRange) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("range", range);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <div className="flex items-center gap-1 overflow-hidden rounded-lg border border-border bg-card/40 p-1 backdrop-blur-sm">
      {ranges.map((r) => (
        <button
          key={r.value}
          aria-pressed={currentRange === r.value}
          aria-label={r.value === "all" ? "All sessions" : "Last " + r.label + " sessions"}
          onClick={() => setRange(r.value)}
          className={`rounded-md px-3 py-1 text-xs font-medium transition ${
            currentRange === r.value
              ? "bg-primary text-primary-foreground shadow-sm"
              : "text-muted-foreground hover:bg-muted hover:text-foreground"
          }`}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}
