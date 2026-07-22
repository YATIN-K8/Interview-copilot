import { NextRequest, NextResponse } from "next/server";
import { analyzeJD } from "@/lib/interviewer-ai";
import { listRoles, createRole } from "@/lib/interviewer-db";

// GET  /api/interviewer/jd/projects/[projectId]/roles
// POST /api/interviewer/jd/projects/[projectId]/roles

export async function GET(
  _req: NextRequest,
  { params }: { params: { projectId: string } }
) {
  try {
    const roles = await listRoles(params.projectId);
    return NextResponse.json(roles);
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: { projectId: string } }
) {
  try {
    const body = await req.json();
    const { title, jd_text, weights } = body;

    const { rubric } = await analyzeJD(jd_text, title);

    const defaultWeights = weights ?? {
      "Skill Relevance": 30,
      "Project Relevance": 30,
      "Experience Relevance": 40,
    };

    const role = await createRole({
      project_id: params.projectId,
      title,
      jd_raw: jd_text,
      role_category: rubric.role_category,
      rubric: rubric as unknown as Record<string, unknown>,
      weights: defaultWeights,
    });

    return NextResponse.json(role, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
