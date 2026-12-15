import { hasLiveKey } from "./ai/live";
import { liveMinutes } from "./ai/allowances";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function interviewDuration(owner: string, minutes: number | null) {
  const { data, error } = await supabaseAdmin.from("interview_time_exemptions")
    .select("owner_id").eq("owner_id", owner).maybeSingle();
  if (error) throw error;
  return liveMinutes(minutes, !data && await hasLiveKey(owner), !!data);
}
