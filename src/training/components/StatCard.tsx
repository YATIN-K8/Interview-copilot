"use client";

import React from "react";
import { TrendingUp, TrendingDown, LucideIcon } from "lucide-react";

export function DeltaBadge({ value, label }: { value: number | null; label: string }) {
  if (value === null) return null;
  const isPositive = value >= 0;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-xs ${
        isPositive
          ? "bg-emerald-400/10 text-emerald-400"
          : "bg-red-400/10 text-red-400"
      }`}
    >
      {isPositive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {isPositive ? "+" : ""}
      {value}% {label}
    </span>
  );
}

interface StatCardProps {
  label: string;
  value: string | number;
  icon: LucideIcon;
  delta?: number | null;
  deltaLabel?: string;
  subtext?: string;
  className?: string;
}

export function StatCard({
  label,
  value,
  icon: Icon,
  delta,
  deltaLabel,
  subtext,
  className = "",
}: StatCardProps) {
  return (
    <div className={`rounded-xl border border-border bg-card p-5 shadow-sm ${className}`}>
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-muted-foreground">
          {label}
        </span>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </div>
      <p className="mt-4 tabular-nums text-3xl font-bold text-foreground">{value}</p>
      <div className="mt-3 min-h-[20px]">
        {delta !== undefined && delta !== null ? (
          <DeltaBadge value={delta} label={deltaLabel ?? ""} />
        ) : subtext ? (
          <p className="text-xs text-muted-foreground">{subtext}</p>
        ) : null}
      </div>
    </div>
  );
}
