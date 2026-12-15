import "server-only";
import { localProvider, type Task } from "./local-trial";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { generationAllowance, reserveUsage } from "@/lib/usage-admission";
import { personalProvider } from "./personal-provider";
import { seal, unseal } from "./personal-security";
import type { Connection } from "./personal-security";

type Owner = { id: string; email?: string | null };
export async function verifiedOwner(user: Owner) {
  if (
    !user.email ||
    user.email.endsWith(".local") ||
    !process.env.AI_CONNECTION_KEY
  )
    return false;
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(user.id);
  if (error) throw Error("Personal AI identity unavailable");
  return (
    !!data.user?.email_confirmed_at &&
    data.user.email?.toLowerCase() === user.email.toLowerCase()
  );
}
export async function readConnection(user: Owner) {
  if (
    !process.env.AI_CONNECTION_KEY ||
    !user.email ||
    user.email.endsWith(".local")
  )
    return null;
  const { data, error } = await supabaseAdmin
    .from("personal_ai_connections")
    .select("sealed")
    .eq("owner_id", user.id)
    .maybeSingle();
  if (error) throw Error("Personal AI storage unavailable");
  if (!data) return null;
  if (!(await verifiedOwner(user)))
    throw Error("Personal AI identity unavailable");
  return unseal(user.id, data.sealed);
}
export async function saveConnection(owner: string, c: Connection | null) {
  const table = supabaseAdmin.from("personal_ai_connections");
  const { error } = c
    ? await table.upsert({ owner_id: owner, sealed: seal(owner, c) })
    : await table.delete().eq("owner_id", owner);
  if (error) throw Error("Personal AI storage unavailable");
}
export async function admitGeneration(user: Owner, task: Task = "plan") {
  const c = await readConnection(user);
  if (!c || (!c.live && (task === "copilot" || task === "report")))
    return {
      personal: localProvider(user.id, task),
      limited: await generationAllowance(user),
    };
  const delay = await reserveUsage("personal:" + user.id, "api");
  return {
    personal: personalProvider(c),
    limited: delay
      ? Response.json(
          { error: "Too many AI requests." },
          { status: 429, headers: { "Retry-After": String(delay) } },
        )
      : null,
  };
}
