import { readinessResponse, wake } from "@/lib/compute";
export const maxDuration=160;
import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { getInterviewByCandidate } from "@/lib/interviewer-db";

export const dynamic = "force-dynamic";

const ROOM_GRANT = "antifirm_meet_guest";
const GRANT_SECONDS = 4 * 60 * 60;
const ROOM_SLUG = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;
const CANDIDATE_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MEET_COOKIES = new Set(["meet_sessionid", "csrftoken"]);

function signature(secret: string, value: string) {
  return createHmac("sha256", secret).update("meet-guest:" + value).digest("hex");
}

function guestRoom(request: NextRequest, secret: string) {
  const grant = request.cookies.get(ROOM_GRANT)?.value.split(".");
  if (grant?.length !== 3) return undefined;
  const [slug, expiry, encoded] = grant;
  if (!ROOM_SLUG.test(slug) || !/^\d+$/.test(expiry) || Number(expiry) <= Date.now() ||
      !/^[0-9a-f]{64}$/.test(encoded)) return undefined;
  return timingSafeEqual(Buffer.from(encoded, "hex"), Buffer.from(signature(secret, slug + "." + expiry), "hex"))
    ? slug : undefined;
}

async function proxy(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const gateway = process.env.MEET_GATEWAY_ORIGIN;
  const key = process.env.MEET_GATEWAY_SECRET;
  const owner = process.env.MEET_PILOT_OWNER_EMAIL?.trim().toLowerCase();
  if (!gateway || !key || !owner) return new NextResponse(null, { status: 404 });
  let origin: URL;
  try {
    origin = new URL(gateway);
  } catch {
    return new NextResponse(null, { status: 503 });
  }
  const localHttp = process.env.NODE_ENV !== "production" && origin.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname);
  if ((origin.protocol !== "https:" && !localHttp) || origin.username || origin.password ||
      origin.pathname !== "/" || origin.search || origin.hash) {
    return new NextResponse(null, { status: 503 });
  }

  const path = (await params).path;
  if (!path.every(segment => segment !== "." && segment !== ".." && /^[\w.-]+$/.test(segment))) {
    return new NextResponse(null, { status: 400 });
  }
  const isGet = request.method === "GET" || request.method === "HEAD";
  const api = path[0] === "api" && path[1] === "v1.0";
  const endpoint = api ? path.slice(2).join("/") : "";
  const roomPage = isGet && path.length === 1 && ROOM_SLUG.test(path[0]);
  const staticAsset = isGet && (path[0] === "assets" || path[0] === "locales" ||
    (path.length === 1 && /\.(?:png|ico|webmanifest)$/.test(path[0])));
  const host = !staticAsset && (await getAuthUser())?.email?.toLowerCase() === owner;
  let grant = guestRoom(request, key);
  let issueGrant = false;
  if (!host && roomPage) {
    const candidate = request.nextUrl.searchParams.get("interview");
    if (candidate && CANDIDATE_ID.test(candidate)) {
      const interview = await getInterviewByCandidate(candidate);
      if (interview?.status === "in_progress" && interview.meet_room_slug === path[0]) {
        grant = path[0];
        issueGrant = true;
      }
    }
  }

  const guestApi = grant && api && isGet &&
    (endpoint === "config" || endpoint === "users/me" || endpoint === "rooms/" + grant);
  if (!staticAsset && !(host && (roomPage || api)) && !(roomPage && grant === path[0]) && !guestApi) {
    return new NextResponse(null, { status: 404 });
  }
  if (api && /^(?:local-host-session|interview-capture|authenticate|logout|application)(?:\/|$)/.test(endpoint)) {
    return new NextResponse(null, { status: 404 });
  }

  if (roomPage && request.method === "HEAD" && request.headers.get("X-Room-Readiness") === "1") {
    return readinessResponse("meet");
  }
  if(roomPage) {try {await wake("meet")} catch{return new NextResponse("Interview room is starting. Reload to retry.",{status:503})}}
  const target = new URL("/meet/" + path.map(encodeURIComponent).join("/") +
    (api ? "/" : ""), origin);
  target.search = request.nextUrl.search;
  const headers = new Headers({ "X-Antifirm-Gateway": key });
  for (const name of ["accept", "content-type", "origin", "referer", "x-csrftoken", "authorization"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const cookies = request.cookies.getAll()
    .filter(cookie => MEET_COOKIES.has(cookie.name) && (host || cookie.name === "csrftoken"))
    .map(cookie => cookie.name + "=" + cookie.value);
  if (cookies.length) headers.set("cookie", cookies.join("; "));
  const body = isGet ? undefined : await request.arrayBuffer();
  if (body && body.byteLength > 128 * 1024) return new NextResponse(null, { status: 413 });

  const upstream = await fetch(target, {
    method: request.method, headers, body, cache: "no-store", redirect: "manual",
    signal: AbortSignal.timeout(45_000),
  }).catch(() => null);
  if (!upstream || (upstream.status >= 300 && upstream.status < 400)) {
    return new NextResponse(null, { status: 502 });
  }
  const response = new NextResponse(upstream.body, { status: upstream.status });
  for (const name of ["content-type", "content-disposition"]) {
    const value = upstream.headers.get(name);
    if (value) response.headers.set(name, value);
  }
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Content-Type-Options", "nosniff");
  for (const cookie of upstream.headers.getSetCookie()) {
    if (/^csrftoken=/.test(cookie) || (host && /^meet_sessionid=/.test(cookie))) {
      response.headers.append("Set-Cookie", cookie);
    }
  }
  if (issueGrant) {
    const value = grant + "." + (Date.now() + GRANT_SECONDS * 1000);
    response.cookies.set(ROOM_GRANT, value + "." + signature(key, value), {
      path: "/meet", httpOnly: true, secure: true, sameSite: "lax", maxAge: GRANT_SECONDS,
    });
  }
  return response;
}

export { proxy as GET, proxy as HEAD, proxy as POST, proxy as PATCH, proxy as DELETE, proxy as PUT };
