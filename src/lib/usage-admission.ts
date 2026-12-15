import "server-only";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/admin";

const budgets = {
  api: [60, 60],
  connectionTests: [5, 60],
  login: [12, 60],
  guestLogin: [60, 60],
  guestLoginClient: [8, 60],
  generation: [60, 86400],
  reports: [60, 86400],
  guestGeneration: [8, 86400],
  starts: [30, 86400],
  personalStarts: [60, 86400],
  transcription: [1440, 86400],
  tts: [120, 86400],
} as const;

export async function reserveUsage(scope: string, feature: keyof typeof budgets, units = 1) {
  const [defaultLimit, window] = budgets[feature];
  const limit = Number(process.env["INTERVIEW_LIMIT_" + feature.toUpperCase()] || defaultLimit);
  if (!Number.isSafeInteger(limit) || limit < 1) throw new Error("Invalid interview quota configuration");
  const { data, error } = await supabaseAdmin.rpc("reserve_interview_usage", {
    p_scope: createHash("sha256").update(scope).digest("hex"),
    p_feature: feature, p_limit: limit, p_units: units, p_window: window,
  });
  if (error || typeof data !== "number") throw new Error("Usage admission unavailable");
  return data;
}

export async function generationAllowance(user: { id: string; email?: string | null }) {
  const guest = /^guest_[0-9a-f-]{36}@[^@]+\.local$/i.test(user.email ?? "");
  const delay = await reserveUsage(user.id, guest ? "guestGeneration" : "generation");
  return delay ? Response.json({ error: "Your daily AI allowance is used. Connect a provider in Settings > AI models or wait for a reset." },
    { status: 429, headers: { "Retry-After": String(delay) } }) : null;
}
