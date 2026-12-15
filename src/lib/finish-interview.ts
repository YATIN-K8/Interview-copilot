import type { SupabaseClient } from "@supabase/supabase-js";

export async function finishInterview(
  db: SupabaseClient, id: string, end: string, duration: number,
  options: { start?: string; closeAt?: string } = {},
) {
  const { data, error } = await db.rpc("finish_interview_once", {
    p_id: id, p_end: end, p_duration: duration,
    p_start: options.start ?? null, p_close_at: options.closeAt ?? null,
  });
  if (error) throw error;
  if (typeof data?.won !== "boolean" || !["COMPLETED", "ABANDONED"].includes(data.status))
    throw new Error("Unexpected session completion result");
  return { won: data.won as boolean, abandoned: data.status === "ABANDONED" };
}
