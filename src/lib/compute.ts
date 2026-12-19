import "server-only";
import { getVercelOidcToken } from "@vercel/oidc";
import { request } from "node:https";
import { setTimeout as delay } from "node:timers/promises";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  ensureRunning,
  StartupPending,
  sweep,
  type Driver,
  type Service,
} from "./compute-policy";

const names = { judge: "antifirm-judge", meet: "antifirm-meet-pilot" };
export const managed = (s: Service) =>
  process.env.ANTIFIRM_ON_DEMAND?.split(",").includes(s) === true;
let cached: { token: string; expires: number } | undefined;
async function access() {
  if (cached && Date.now() < cached.expires) return cached.token;
  const audience = process.env.ANTIFIRM_WIF_PROVIDER;
  if (!audience?.startsWith("//iam.googleapis.com/projects/"))
    throw Error("Missing workload identity");
  const response = await fetch("https://sts.googleapis.com/v1/token", {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      audience,
      grantType: "urn:ietf:params:oauth:grant-type:token-exchange",
      requestedTokenType: "urn:ietf:params:oauth:token-type:access_token",
      subjectTokenType: "urn:ietf:params:oauth:token-type:jwt",
      subjectToken: await getVercelOidcToken(),
      scope: "https://www.googleapis.com/auth/compute",
    }),
  });
  if (!response.ok) throw Error("Compute authentication unavailable");
  const data = await response.json();
  if (!data.access_token) throw Error("Missing access token");
  cached = {
    token: data.access_token,
    expires: Date.now() + Math.min(300, data.expires_in - 60) * 1000,
  };
  return cached.token;
}
async function google(s: Service, path = "", method = "GET") {
  const project = process.env.ANTIFIRM_COMPUTE_PROJECT?.trim();
  if (!project || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project))
    throw Error("Configure ANTIFIRM_COMPUTE_PROJECT before enabling automatic startup");
  const url =
    `https://compute.googleapis.com/compute/v1/projects/${project}/zones/asia-south1-a/instances/` +
    names[s] +
    path;
  const r = await fetch(url, {
    method,
    headers: { authorization: "Bearer " + (await access()) },
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (r.status === 409 && path === "/start") return {};
  if (!r.ok) throw Error("Compute " + s + " HTTP " + r.status);
  return r.json();
}
async function ready(s: Service) {
  if (s === "judge") {
    const { ca, cert, key, ip } = JSON.parse(
      Buffer.from(process.env.JUDGE0_TLS || "", "base64").toString(),
    );
    return new Promise<boolean>((resolve) => {
      const req = request(
        {
          hostname: ip,
          servername: "antifirm-server",
          ca,
          cert,
          key,
          path: "/submissions/batch?base64_encoded=true&tokens=00000000-0000-4000-8000-000000000000&fields=status",
          signal: AbortSignal.timeout(2000),
        },
        (res) => {
          res.resume();
          resolve(res.statusCode === 200);
        },
      );
      req.on("error", () => resolve(false));
      req.end();
    });
  }
  const api = process.env.MEET_INTERNAL_API_URL,
    secret = process.env.MEET_GATEWAY_SECRET;
  if (!api?.startsWith("https://") || !secret)
    throw Error("Missing Meet configuration");
  const r = await fetch(api.replace(/\/?$/, "/config/"), {
    headers: {
      "X-Antifirm-Gateway": secret,
      Origin: process.env.MEET_BRIDGE_ORIGIN || "",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(2200),
  }).catch(() => null);
  return (
    !!r?.ok && r.headers.getSetCookie().some((v) => v.startsWith("csrftoken="))
  );
}
function driver(s: Service): Driver {
  return {
    now: Date.now,
    delay,
    async action(op) {
      const { data, error } = await supabaseAdmin.rpc("vm_action", { s, op });
      if (error || typeof data !== "string")
        throw Error("Activity check unavailable");
      return data;
    },
    state: () => google(s, "?fields=status,lastStartTimestamp"),
    async power(op) {
      await google(s, "/" + op, "POST");
      console.info("compute", s, op);
    },
    async sample() {
      const res = await google(
        s,
        "/getGuestAttributes?queryPath=antifirm%2Factivity",
      );
      return JSON.parse(res.queryValue.items[0].value);
    },
    ready: () => ready(s),
  };
}
const flights = new Map<string, Promise<void>>();
export async function wake(s: Service, probe = false) {
  if (!managed(s)) return;
  const key = probe ? s + ":probe" : s;
  const pending = flights.get(key);
  if (pending) return pending;
  const begin = Date.now();
  const p = ensureRunning(driver(s), probe ? 35000 : 115000).finally(() => {
    flights.delete(key);
    console.info("compute readiness elapsed", s, Date.now() - begin);
  });
  flights.set(key, p);
  return p;
}

// Called only after the route has verified the owner, user or room invitation.
export async function readinessResponse(s: Service) {
  try {
    await wake(s, true);
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return new Response(null, {
      status: error instanceof StartupPending ? 202 : 503,
      headers: { "Retry-After": "3", "Cache-Control": "no-store" },
    });
  }
}
export function idleCheck(s: Service) {
  return managed(s) ? sweep(s, driver(s)) : "disabled";
}
