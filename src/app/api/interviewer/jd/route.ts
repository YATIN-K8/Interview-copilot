import { generationAllowance } from "@/lib/usage-admission";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { analyzeJD } from "@/lib/interviewer-ai";
import {
  listProjects,
  createProject,
} from "@/lib/interviewer-db";

// POST /api/interviewer/jd/analyze
// GET  /api/interviewer/jd/projects
// POST /api/interviewer/jd/projects

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const projects = await listProjects(user.id);
    return NextResponse.json(projects);
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const body = await req.json();

    // Route: analyze JD (no project context)
    if (body.jd_text && body.role_title && !body.name) {
      const limited = await generationAllowance(user);
      if (limited) return limited;
      const result = await analyzeJD(body.jd_text, body.role_title);
      return NextResponse.json(result, { status: 200 });
    }

    // Route: create project
    const project = await createProject({
      name: body.name,
      company: body.company ?? "",
      headcount: body.headcount ?? 1,
      org_id: user.id,
    });
    return NextResponse.json(project, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
