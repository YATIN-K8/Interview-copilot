import { readLimitedJson } from "@/lib/read-limited-json";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getInterview } from "@/lib/interviewer-db";
import { reportTicket, syncMeetReport } from "@/lib/human-meet";

export async function POST(req: NextRequest) {
  const token = req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if (!token) return new NextResponse(null, { status: 403 });
  const body = await readLimitedJson(req, 4096);
  if (!body || typeof body !== "object" || !("id" in body) || typeof body.id !== "string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(body.id))
    return new NextResponse(null, { status: 400 });
  const interview = await getInterview(body.id);
  const host = interview?.meet_host_user_id;
  if (!interview || !host || !timingSafeEqual(Buffer.from(token, "hex"), Buffer.from(reportTicket(interview.id, host), "hex")))
    return new NextResponse(null, { status: 403 });
  const result = await syncMeetReport(interview, host);
  return new NextResponse(null, { status: result.meet_report ? 204 : 409 });
}
