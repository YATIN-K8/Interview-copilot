import { z } from "zod";
import { NextResponse } from "next/server";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await prisma.userSettings.upsert({
    where: { userId: session.user.id },
    create: { userId: session.user.id },
    update: {uiLanguage:"en",questionLanguage:"en"},
  });

  return NextResponse.json(settings);
}

export async function PUT(request: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const result = z.object({
    feedbackMode:z.enum(["live","silent"]),
    uiLanguage:z.literal("en"),
    questionLanguage:z.literal("en"),
    defaultDifficulty:z.enum(["junior","mid","senior"]),
    defaultCategories:z.array(z.string().max(40)).max(10),
    targetStack:z.array(z.string().max(60)).max(30),
    outputModality:z.enum(["text","voice"]),
    voiceSpeed:z.number().min(0.5).max(2),
  }).partial().safeParse(await request.json().catch(()=>null));
  if (!result.success) return NextResponse.json({error:"Invalid preferences"},{status:400});
  const data = result.data;
  const settings = await prisma.userSettings.upsert({
    where: { userId: session.user.id },
    create: { userId: session.user.id, ...data },
    update: data,
  });

  return NextResponse.json(settings);
}
