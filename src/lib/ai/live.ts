import "server-only";
import { localProvider, localTrial } from "./local-trial";
import { createHash } from "node:crypto";
import { supabaseAdmin as db } from "@/lib/supabase/admin";
import { unseal, type Connection } from "./personal-security";
import { personalProvider } from "./personal-provider";
import { reserveUsage } from "@/lib/usage-admission";
type Kind = "voice" | "meet";
export async function hasLiveKey(owner: string) {
  if (!process.env.AI_CONNECTION_KEY) return false;
  const { data, error } = await db
    .from("personal_ai_connections")
    .select("sealed")
    .eq("owner_id", owner)
    .maybeSingle();
  if (error) throw Error("AI connection unavailable");
  return data ? unseal(owner, data.sealed).live : false;
}

export async function reserveLiveStart(owner: string) {
  return reserveUsage(
    owner,
    (await hasLiveKey(owner)) ? "personalStarts" : "starts",
  );
}

async function lookup(
  kind: Kind,
  id: string,
  owner: string,
  create = false,
): Promise<Connection | null> {
  const { data: binding, error } = await db
    .from("live_ai_bindings")
    .select("owner_id,fingerprint")
    .eq("kind", kind)
    .eq("run_id", id)
    .maybeSingle();
  if (error || (binding && binding.owner_id !== owner))
    throw Error("Interview routing unavailable");
  if (binding ? !binding.fingerprint : !create) return null;
  const { data: row, error: failure } = await db
    .from("personal_ai_connections")
    .select("sealed")
    .eq("owner_id", owner)
    .maybeSingle();
  if (failure) throw Error("AI connection unavailable");
  const hash = row
    ? createHash("sha256").update(row.sealed).digest("hex")
    : null;
  if (binding && hash !== binding.fingerprint)
    throw Error("Interview connection changed");
  const c = row ? unseal(owner, row.sealed) : null;
  if (!binding) {
    const { error } = await db.from("live_ai_bindings").insert({
      kind,
      run_id: id,
      owner_id: owner,
      fingerprint: c?.live ? hash : null,
    });
    if (error?.code === "23505") return lookup(kind, id, owner, false);
    if (error) throw Error("Cannot bind AI provider");
  }
  return c?.live ? c : null;
}
export async function bindLive(kind: Kind, id: string, owner: string) {
  const c = await lookup(kind, id, owner, true);
  return c
    ? { speech: c.speech }
    : localTrial(owner)
      ? { speech: true }
      : undefined;
}
export async function liveConnection(kind: Kind, id: string, owner: string) {
  return lookup(kind, id, owner);
}
export async function liveGeneration(
  id: string,
  owner: string,
  create = false,
) {
  const c = await lookup("voice", id, owner, create);
  const delay = await reserveUsage(
    c ? "personal:" + owner : owner,
    c ? "api" : create ? "generation" : "reports",
  );
  return {
    delay,
    personal: c
      ? personalProvider(c)
      : localProvider(owner, create ? "interviewer" : "report"),
  };
}
