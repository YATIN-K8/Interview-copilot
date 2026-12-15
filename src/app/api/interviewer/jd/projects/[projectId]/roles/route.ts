import { admitGeneration } from "@/lib/ai/personal";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import { analyzeJD } from "@/lib/interviewer-ai";
import { listRoles, createRole, getProject } from "@/lib/interviewer-db";


// GET  /api/interviewer/jd/projects/[projectId]/roles
// POST /api/interviewer/jd/projects/[projectId]/roles

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    if ((await getProject((await params).projectId))?.org_id !== user.id)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    const roles = await listRoles((await params).projectId);
    return NextResponse.json(roles);
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ projectId: string }> }
) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    if ((await getProject((await params).projectId))?.org_id !== user.id)
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    const body = await req.json();
    const { title, jd_text, weights } = body;

    const { personal, limited } = await admitGeneration(user);
    if (limited) return limited;

    const { rubric } = await analyzeJD(personal, jd_text, title);

    const defaultWeights = weights ?? {
      "Skill Relevance": 30,
      "Project Relevance": 30,
      "Experience Relevance": 40,
    };

    const role = await createRole({
      project_id: (await params).projectId,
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
