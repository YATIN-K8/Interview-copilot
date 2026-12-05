import "server-only";
import { createHmac, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { updateInterview, type IInterview } from "@/lib/interviewer-db";

// This adapter uses Meet's loopback-only development host session.
const api = process.env.MEET_INTERNAL_API_URL || "http://localhost:8071/api/v1.0/";
const origin = process.env.MEET_BRIDGE_ORIGIN || "http://localhost:3000";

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
  const secret = process.env.MEET_HOST_BRIDGE_SECRET;
  if (!secret) throw new Error("Meet host signing is unavailable.");
  const config = await fetch(api + "config/", { headers: { Origin: origin }, cache: "no-store" });
  const bootstrap = config.headers.getSetCookie().map(cookie => cookie.split(";", 1)[0])
    .find(cookie => cookie.startsWith("csrftoken="));
  if (!config.ok || !bootstrap) throw new Error("Could not initialize the Meet session.");
  const assertion = JSON.stringify({ host, interview: interviewId, issued: Math.floor(Date.now() / 1000), nonce: randomUUID() });
  const signature = createHmac("sha256", secret).update(assertion).digest("hex");
  const session = await fetch(api + "local-host-session/", {
    method: "POST", headers: { Origin: origin, Cookie: bootstrap, "X-CSRFToken": bootstrap.slice("csrftoken=".length), "Content-Type": "application/json", "X-Meet-Assertion": signature }, body: assertion, cache: "no-store",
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
  const { pairs } = await meetSession(userId, interview.id);
  const saved = await fetch(api + "interviews/saved/" + encodeURIComponent(interview.id) + "/", {
    headers: { Cookie: pairs.join("; "), Origin: origin }, cache: "no-store",
  });
  if (!saved.ok) throw new Error("Could not retrieve the saved interview report.");
  const snapshot = await saved.json();
  if (snapshot.slug !== interview.meet_room_slug) throw new Error("Interview room mismatch.");
  if (!snapshot.report) return {
    ...interview,
    report_state: snapshot.state === "preparing" || snapshot.state === "needs_review" ? snapshot.state as "preparing" | "needs_review" : undefined,
  };
  return updateInterview(interview.id, {
    status: "completed",
    completed_at: snapshot.assessment?.completed_at || interview.completed_at || new Date().toISOString(),
    meet_report: { report: snapshot.report, assessment: snapshot.assessment },
    transcript: snapshot.transcript.map((turn: {speaker: string; text: string}) => turn.speaker + ": " + turn.text).join("\n"),
  });
}

export async function prepareMeet(interview: IInterview, brief: string, userId: string, baselineQuestions?: string[]) {
  if (interview.meet_host_user_id && interview.meet_host_user_id !== userId) {
    throw new Error("This interview belongs to another workspace user.");
  }
  const { cookies, pairs, csrf } = await meetSession(userId, interview.id);
  let slug = interview.meet_room_slug;
  if (!slug || baselineQuestions) {
    const response = await fetch(api + "interviews/", {
      method: "POST", cache: "no-store",
      headers: { Origin: origin, Cookie: pairs.join("; "), "X-CSRFToken": csrf, "Content-Type": "application/json" },
      body: JSON.stringify({
        creation_key: interview.id,
        report_ticket: reportTicket(interview.id, userId),
        dashboard_port: Number(new URL(process.env.NEXTAUTH_URL || origin).port) || 3000,
        brief: brief.trim().slice(0, 6000) || "Human interview",
        baseline_questions: baselineQuestions,
      }),
    });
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
