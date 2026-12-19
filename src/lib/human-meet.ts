import "server-only";
import {wake} from "@/lib/compute";
import { bindLive, liveConnection } from "@/lib/ai/live";
import { createHmac, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { updateInterview, type IInterview } from "@/lib/interviewer-db";

function meetConfig() {
  const development = process.env.NODE_ENV !== "production";
  const apiValue = process.env.MEET_INTERNAL_API_URL ||
    (development ? "http://localhost:8071/api/v1.0/" : "");
  const originValue = process.env.MEET_BRIDGE_ORIGIN ||
    (development ? "http://localhost:3000" : "");
  if (!apiValue || !originValue) {
    throw new Error("Configure MEET_INTERNAL_API_URL and MEET_BRIDGE_ORIGIN for the hosted Meet service.");
  }

  let apiUrl: URL;
  let bridgeUrl: URL;
  try {
    apiUrl = new URL(apiValue);
    bridgeUrl = new URL(originValue);
  } catch {
    throw new Error("Meet service URLs are invalid.");
  }
  if (!development && ["localhost", "127.0.0.1", "[::1]"].includes(apiUrl.hostname)) {
    throw new Error("MEET_INTERNAL_API_URL must point to the hosted Meet service in production.");
  }
  if (!development && apiUrl.protocol !== "https:") {
    throw new Error("MEET_INTERNAL_API_URL must use HTTPS in production.");
  }
  if (!development && ["localhost", "127.0.0.1", "[::1]"].includes(bridgeUrl.hostname)) {
    throw new Error("MEET_BRIDGE_ORIGIN must be the hosted Antifirm origin in production.");
  }
  if (!development && bridgeUrl.protocol !== "https:") {
    throw new Error("MEET_BRIDGE_ORIGIN must use HTTPS in production.");
  }
  return {
    api: apiUrl.href.endsWith("/") ? apiUrl.href : `${apiUrl.href}/`,
    origin: bridgeUrl.origin,
    gatewayHeaders: process.env.MEET_GATEWAY_SECRET
      ? new Headers({ "X-Antifirm-Gateway": process.env.MEET_GATEWAY_SECRET })
      : new Headers(),
  };
}

export function meetFrontendOrigin() {
  const configured = process.env.MEET_FRONTEND_ORIGIN;
  if (!configured && process.env.NODE_ENV !== "production") return "http://localhost:3001";
  let url: URL;
  try {
    url = new URL(configured ?? "");
  } catch {
    throw new Error("Configure a valid MEET_FRONTEND_ORIGIN.");
  }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      (process.env.NODE_ENV === "production" && (url.protocol !== "https:" ||
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) {
    throw new Error("Configure an HTTPS MEET_FRONTEND_ORIGIN for the hosted Meet frontend.");
  }
  if (process.env.NODE_ENV === "production") {
    const dashboard = new URL(process.env.MEET_BRIDGE_ORIGIN ?? "");
    const path = url.pathname.replace(/\/$/, "");
    if (path) {
      if (url.origin !== dashboard.origin || path !== "/meet" || url.search || url.hash) {
        throw new Error("Use the Antifirm origin followed by /meet for same-origin Meet.");
      }
      return url.origin + path;
    }
    if (url.origin === dashboard.origin) {
      throw new Error("Configure /meet as the same-origin Meet path.");
    }
    const domain = process.env.MEET_SHARED_COOKIE_DOMAIN?.trim().toLowerCase().replace(/^\./, "");
    const inDomain = (hostname: string) => hostname === domain || hostname.endsWith("." + domain);
    if (!domain || !domain.includes(".") || !inDomain(url.hostname) || !inDomain(dashboard.hostname)) {
      throw new Error("Host Antifirm and Meet on the same site and configure MEET_SHARED_COOKIE_DOMAIN.");
    }
  }
  return url.origin;
}

const localCallbackPorts = [3000, 3391, 3394, 3407];

function dashboardPort(requestHost: string) {
  if (process.env.NODE_ENV === "production") {
    // Hosted Meet uses its configured callback URL, not a local dashboard port.
    return undefined;
  }
  const localMatch = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::(\d{1,5}))?$/i.exec(requestHost);
  const port = localMatch?.[1] ? Number(localMatch[1]) : 3000;
  if (!localCallbackPorts.includes(port)) {
    throw new Error("Use port 3000, 3391, 3394, or 3407 for local Meet report delivery.");
  }
  return port;
}

export async function currentHost() {
  const user = await getAuthUser();
  return user?.id;
}

export function reportTicket(id: string, host: string) {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Report delivery signing is unavailable.");
  return createHmac("sha256", secret).update(JSON.stringify(["meet-report-v1", id, host])).digest("hex");
}

async function meetSession(host: string, interviewId: string) {
  const { api, origin, gatewayHeaders } = meetConfig();
  const secret = process.env.MEET_HOST_BRIDGE_SECRET;
  if (!secret) throw new Error("Meet host signing is unavailable.");
  await wake("meet");
  const bridgeHeaders = Object.fromEntries(gatewayHeaders);
  const config = await fetch(api + "config/", { headers: { ...bridgeHeaders, Origin: origin }, cache: "no-store", signal: AbortSignal.timeout(12000) });
  const bootstrap = config.headers.getSetCookie().map(cookie => cookie.split(";", 1)[0])
    .find(cookie => cookie.startsWith("csrftoken="));
  if (!config.ok || !bootstrap) throw new Error("Could not initialize the Meet session.");
  const assertion = JSON.stringify({ host, interview: interviewId, issued: Math.floor(Date.now() / 1000), nonce: randomUUID() });
  const signature = createHmac("sha256", secret).update(assertion).digest("hex");
  const session = await fetch(api + "local-host-session/", {
    method: "POST", headers: { ...bridgeHeaders, Origin: origin, Cookie: bootstrap, "X-CSRFToken": bootstrap.slice("csrftoken=".length), "Content-Type": "application/json", "X-Meet-Assertion": signature }, body: assertion, cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  if (!session.ok) throw new Error("The local Meet host session is unavailable.");
  const cookies = session.headers.getSetCookie();
  const pairs = cookies.map(value => value.split(";", 1)[0]);
  const csrf = pairs.find(value => value.startsWith("csrftoken="))?.slice("csrftoken=".length);
  const sessionCookie = pairs.find(value => value.startsWith("meet_sessionid="));
  if (!csrf || !sessionCookie) throw new Error("Meet did not establish the host session.");
  return { cookies, pairs, csrf };
}

export async function syncMeetReport(interview: IInterview, userId: string) {
  if (interview.meet_report || !interview.meet_room_slug) return interview;
  if (interview.meet_host_user_id !== userId) throw new Error("Interview owner mismatch.");
  const { api, origin, gatewayHeaders } = meetConfig();
  const { pairs } = await meetSession(userId, interview.id);
  const saved = await fetch(api + "interviews/saved/" + encodeURIComponent(interview.id) + "/", {
    headers: { ...Object.fromEntries(gatewayHeaders), Cookie: pairs.join("; "), Origin: origin }, cache: "no-store", signal: AbortSignal.timeout(12000),
  });
  if (!saved.ok) throw new Error("Could not retrieve the saved interview report.");
  const snapshot = await saved.json();
  if (snapshot.slug !== interview.meet_room_slug) throw new Error("Interview room mismatch.");
  if (!snapshot.report) return {
    ...interview,
    report_state: snapshot.state === "preparing" || snapshot.state === "needs_review" || snapshot.state === "unanswered" ? snapshot.state as "preparing" | "needs_review" | "unanswered" : undefined,
  };
  return updateInterview(interview.id, {
    status: "completed",
    completed_at: snapshot.assessment?.completed_at || interview.completed_at || new Date().toISOString(),
    meet_report: { report: snapshot.report, assessment: snapshot.assessment },
    transcript: snapshot.transcript.map((turn: {speaker: string; text: string}) => turn.speaker + ": " + turn.text).join("\n"),
  });
}

export class MeetInterviewEndedError extends Error {
  constructor() {
    super("This interview room has already ended. Duplicate the interview to start a new room.");
  }
}

export async function prepareMeet(interview: IInterview, brief: string, userId: string, baselineQuestions?: string[]) {
  const requestHost = (await headers()).get("host") || "";
  const { api, origin, gatewayHeaders } = meetConfig();
  if (process.env.NODE_ENV === "production") meetFrontendOrigin();
  const localDashboardPort = dashboardPort(requestHost);
  if (interview.meet_host_user_id && interview.meet_host_user_id !== userId) {
    throw new Error("This interview belongs to another workspace user.");
  }
  const { cookies, pairs, csrf } = await meetSession(userId, interview.id);
  let slug = interview.meet_room_slug;
  if (!slug || baselineQuestions) {
    const personal = await bindLive("meet", interview.id, userId);
    const confirmed = personal && await liveConnection("meet", interview.id, userId);
    const allowance = confirmed ? createHmac("sha256", process.env.MEET_HOST_BRIDGE_SECRET!)
      .update("personal-live-v1:" + userId + ":" + interview.id).digest("hex") : undefined;
    const response = await fetch(api + "interviews/", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(12000),
      headers: { ...Object.fromEntries(gatewayHeaders), Origin: origin, Cookie: pairs.join("; "), "X-CSRFToken": csrf, "Content-Type": "application/json" },
      body: JSON.stringify({
        creation_key: interview.id,
        personal_ai: personal,
        personal_allowance: allowance,
        report_ticket: reportTicket(interview.id, userId),
        dashboard_port: localDashboardPort,
        brief: brief.trim().slice(0, 6000) || "Human interview",
        baseline_questions: baselineQuestions,
      }),
    });
    if (response.status === 403) {
      const rejection = await response.json().catch(() => null);
      if (rejection?.detail === "This interview has ended.") throw new MeetInterviewEndedError();
    }
    if (!response.ok) throw new Error("Could not provision the La Suite Meet interview room.");
    const room = await response.json();
    slug = room.slug as string;
    if (!interview.meet_room_slug) await updateInterview(interview.id, { meet_room_slug: slug, meet_host_user_id: userId });
  }
  return { slug, cookies };
}

export function hostResponse(payload: Record<string, unknown>, cookies: string[], status = 200) {
  const response = NextResponse.json(payload, { status, headers: { "Cache-Control": "no-store" } });
  for (const cookie of cookies) {
    if (/^(meet_sessionid|csrftoken)=/.test(cookie)) response.headers.append("Set-Cookie", cookie);
  }
  return response;
}
