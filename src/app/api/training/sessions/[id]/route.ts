import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { closePractice } from "@/training/lib/complete";

export async function PATCH(request: Request,{ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session) return new Response(null,{status:401});
  if ((await request.json().catch(()=>null))?.action !== "finish") return new Response(null,{status:400});
  const run = await prisma.session.findFirst({where:{id,userId:session.user.id}});
  if (!run) return new Response(null,{status:404});
  const score = run.completedAt ? run.score : await prisma.$transaction(tx=>closePractice(tx,run));
  return Response.json({score},{status:score === null ? 409 : 200});
}

export async function DELETE(_: Request,{ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session) return new Response(null,{status:401});
  const result = await prisma.session.deleteMany({where:{id,userId:session.user.id}});
  return Response.json({success:!!result.count},{status:result.count ? 200 : 404});
}
