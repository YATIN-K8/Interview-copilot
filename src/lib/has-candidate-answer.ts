import type { SupabaseClient } from "@supabase/supabase-js";

export async function hasCandidateAnswer(db: SupabaseClient, sessionId: string) {
  const { data, error } = await db.from("messages")
    .select("content").eq("sessionId", sessionId).eq("role", "USER").eq("contentType", "TEXT");
  if (error) throw error;
  return Boolean(data?.some(row => row.content?.trim()));
}
