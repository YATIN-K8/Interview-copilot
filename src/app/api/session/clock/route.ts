import { hasCandidateSession } from "@/lib/candidate-session";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { z } from "zod";

export async function POST(request: Request) {
  const id = z.string().uuid().safeParse(await request.json().catch(() => null));
  if (!id.success || !await hasCandidateSession(id.data)) return new Response(null, { status: 403 });
  const { data, error } = await supabaseAdmin.rpc("interview_clock", { p_session: id.data });
  if (error) return new Response(null, { status: 503 });
  return Response.json({ ms: data });
}
