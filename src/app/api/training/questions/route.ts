import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { z } from "zod";

export async function PUT(request:Request) {
  const session = await auth();
  if (!session) return new Response(null,{status:401});
  const body = z.object({ id:z.string().max(100), saved:z.boolean() }).safeParse(await request.json().catch(()=>null));
  if (!body.success) return new Response(null,{status:400});
  const { id,saved } = body.data;
  const question = await prisma.questionBank.findFirst({where:{id,isActive:true,language:"en"},select:{id:true}});
  if (!question) return new Response(null,{status:404});
  const userId = session.user.id;
  await prisma.userSettings.upsert({where:{userId},create:{userId},update:{}});
  if (saved) {
    await prisma.$executeRaw`UPDATE antifirm_practice."UserSettings" SET "savedQuestions"=array_append("savedQuestions",${id})
      WHERE "userId"=${userId}::uuid AND NOT (${id}=ANY("savedQuestions"))`;
  } else {
    await prisma.$executeRaw`UPDATE antifirm_practice."UserSettings" SET "savedQuestions"=array_remove("savedQuestions",${id})
      WHERE "userId"=${userId}::uuid`;
  }
  return new Response(null,{status:204});
}
