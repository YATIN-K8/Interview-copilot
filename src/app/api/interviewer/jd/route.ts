import { NextRequest, NextResponse } from "next/server";
import { analyzeJD } from "@/lib/interviewer-ai";
import {
  listProjects,
  createProject,
  listRoles,
  createRole,
} from "@/lib/interviewer-db";

// POST /api/interviewer/jd/analyze
// GET  /api/interviewer/jd/projects
// POST /api/interviewer/jd/projects

export async function GET() {
  try {
    const projects = await listProjects();
    return NextResponse.json(projects);
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    // Route: analyze JD (no project context)
    if (body.jd_text && body.role_title && !body.name) {
      const result = await analyzeJD(body.jd_text, body.role_title);
      return NextResponse.json(result, { status: 200 });
    }

    // Route: create project
    const project = await createProject({
      name: body.name,
      company: body.company ?? "",
      headcount: body.headcount ?? 1,
      org_id: body.org_id,
    });
    return NextResponse.json(project, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
