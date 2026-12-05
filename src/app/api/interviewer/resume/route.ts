import { generationAllowance } from "@/lib/usage-admission";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/lib/auth";
import {
  listCandidates,
  createCandidate,
  getCandidate,
  updateCandidate,
  getRole,
  canAccessRole,
  canAccessCandidate,
} from "@/lib/interviewer-db";
import { parseResumeText, computeFitScore } from "@/lib/interviewer-ai";
import { createClient } from "@supabase/supabase-js";

const MAX_FILE_SIZE_MB = 10;

// ── Helpers ───────────────────────────────────────────────────────────────────

function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

async function extractTextFromFile(file: File): Promise<string> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const filename = file.name.toLowerCase();

  if (filename.endsWith(".txt")) {
    return buffer.toString("utf-8");
  }

  if (filename.endsWith(".pdf")) {
    // Use pdf-parse for PDF extraction
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const pdfParse = require("pdf-parse") as (input: Buffer) => Promise<{ text: string }>;
      const data = await pdfParse(buffer);
      return data.text;
    } catch {
      throw new Error("Could not extract text from PDF. Use a text-based PDF.");
    }
  }

  if (filename.endsWith(".docx") || filename.endsWith(".doc")) {
    try {
      const mammoth = (await import("mammoth")).default;
      const result = await mammoth.extractRawText({ buffer });
      return result.value;
    } catch {
      throw new Error("Could not extract text from DOCX.");
    }
  }

  throw new Error(`Unsupported file format. Use PDF, DOCX, or TXT.`);
}

// ── GET /api/interviewer/resume/roles/[roleId]/candidates ─────────────────────
// ── POST /api/interviewer/resume/candidates ───────────────────────────────────
// ── GET  /api/interviewer/resume/candidates/[id] ─────────────────────────────
// ── POST /api/interviewer/resume/candidates/[id]/upload ──────────────────────
// ── POST /api/interviewer/resume/candidates/[id]/score ───────────────────────

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const roleId = searchParams.get("role_id");
  const candidateId = searchParams.get("candidate_id");

  try {
    if (candidateId) {
      const candidate = await getCandidate(candidateId);
      if (!candidate || !await canAccessCandidate(candidate, user.id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
      return NextResponse.json(candidate);
    }
    if (roleId) {
      if (!await canAccessRole(await getRole(roleId), user.id))
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      const candidates = await listCandidates(roleId);
      return NextResponse.json(candidates);
    }
    return NextResponse.json({ error: "Missing role_id or candidate_id" }, { status: 400 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const user = await getAuthUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { searchParams } = new URL(req.url);
  const action = searchParams.get("action");
  const candidateId = searchParams.get("candidate_id");

  try {
    // Action: score
    if (action === "score" && candidateId) {
      const candidate = await getCandidate(candidateId);
      if (!candidate || !await canAccessCandidate(candidate, user.id)) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });
      if (!candidate.parsed_resume) return NextResponse.json({ error: "Upload resume first" }, { status: 422 });

      const role = await getRole(candidate.role_id);
      if (!role?.rubric) return NextResponse.json({ error: "Role rubric not found" }, { status: 422 });

      const limited = await generationAllowance(user);
      if (limited) return limited;
      const result = await computeFitScore(
        candidate.parsed_resume as unknown as import("@/lib/interviewer-ai").ParsedResume,
        role.rubric as unknown as import("@/lib/interviewer-ai").JDRubric,
        role.weights
      );
      await updateCandidate(candidateId, {
        fit_score: result.fit_score,
        fit_score_breakdown: result.breakdown,
      });
      return NextResponse.json(result);
    }

    // Action: upload resume
    if (action === "upload" && candidateId) {
      const candidate = await getCandidate(candidateId);
      if (!candidate || !await canAccessCandidate(candidate, user.id)) return NextResponse.json({ error: "Candidate not found" }, { status: 404 });

      const limited = await generationAllowance(user);
      if (limited) return limited;
      const formData = await req.formData();
      const file = formData.get("file") as File;
      if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

      const ext = file.name.split(".").pop()?.toLowerCase();
      if (!["pdf", "docx", "doc", "txt"].includes(ext ?? "")) {
        return NextResponse.json({ error: "Unsupported file type. Use PDF, DOCX, or TXT." }, { status: 422 });
      }
      if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
        return NextResponse.json({ error: `File too large. Max ${MAX_FILE_SIZE_MB}MB.` }, { status: 413 });
      }

      const resumeText = await extractTextFromFile(file);
      const parsed = await parseResumeText(resumeText);

      // Keep the original resume in a private bucket.
      const sb = getServiceClient();
      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const storagePath = `interviewer-resumes/${candidateId}.${ext}`;
      const { error: storageError } = await sb.storage.from("resumes").upload(storagePath, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: true,
      });
      if (storageError) {
        console.error("Could not store candidate resume:", storageError.message);
        return NextResponse.json({ error: "Could not save the resume. Please try again." }, { status: 502 });
      }

      // Build claim graph
      const claimGraph: Record<string, unknown> = {};
      for (const claim of parsed.claims) {
        claimGraph[claim.claim_id] = {
          text: claim.text,
          category: claim.category,
          evidence_sources: {
            resume: claim.evidence_present,
            external_profile: null,
            interview: null,
          },
          confidence: claim.confidence,
        };
      }

      await updateCandidate(candidateId, {
        parsed_resume: parsed as unknown as Record<string, unknown>,
        claim_graph: claimGraph,
        resume_uploaded: true,
        resume_storage_path: storagePath,
      });

      return NextResponse.json({
        candidate_id: candidateId,
        parsed_name: parsed.candidate_name,
        total_claims: parsed.claims.length,
        claims_with_evidence: parsed.claims.filter((c) => c.evidence_present).length,
        claims_without_evidence: parsed.claims.filter((c) => !c.evidence_present).length,
        message: "Resume parsed. Run /score to compute Fit Score.",
      });
    }

    // Action: create candidate
    const body = await req.json();
    if (!await canAccessRole(await getRole(body.role_id), user.id))
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    const candidate = await createCandidate({
      role_id: body.role_id,
      name: body.name,
      email: body.email,
      source: body.source,
    });
    return NextResponse.json(candidate, { status: 201 });
  } catch (e: unknown) {
    return NextResponse.json({ error: String(e) }, { status: 500 });
  }
}
