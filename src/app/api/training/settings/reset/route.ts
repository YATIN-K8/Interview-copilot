import { NextResponse } from "next/server";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";

export async function POST() {
  const session = await auth();

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  await prisma.$transaction([
    prisma.session.deleteMany({where:{userId}}),
    prisma.userSettings.updateMany({where:{userId},data:{savedQuestions:[]}}),
  ]);
  return NextResponse.json({success:true});
}
