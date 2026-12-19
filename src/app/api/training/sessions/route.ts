import { z } from "zod";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { selectNextQuestion } from "@/training/lib/questions";
import { PracticeQuota } from "@/training/lib/ai";
import { plannedQuestions } from "@/training/lib/questions/constants";
import { practiceMinutes } from "@/lib/ai/allowances";
import { readConnection } from "@/lib/ai/personal";
import { reserveUsage } from "@/lib/usage-admission";

class StartLimit extends Error {}

const options = z.object({
  category:z.enum(["technical","behavioral","coding","system_design","mixed"]),
  difficulty:z.enum(["junior","mid","senior"]),
  durationMinutes:z.number().int().refine(v=>[5,15,30,60].includes(v)).optional(),
  totalQuestions:z.number().int().min(1).max(15),
  language:z.literal("en").default("en"),
  targetStack:z.array(z.string().max(60)).max(30).default([]),
  outputModality:z.enum(["voice","text"]).default("text"),
  feedbackMode:z.enum(["live","silent"]).default("live"),
  timerEnabled:z.boolean().default(true),
  questionId:z.string().max(100).optional(),
});

export async function POST(request: Request) {
  const session = await auth();
  if (!session) return Response.json({error:"Sign in required"},{status:401});
  const input = options.safeParse(await request.json().catch(()=>null));
  if (!input.success) return Response.json({error:"Invalid practice settings"},{status:400});
  const userId = session.user.id;
  const {questionId, durationMinutes, outputModality, ...plan} = input.data;
  try {
    const selected = questionId ? await prisma.questionBank.findFirst({
      where:{id:questionId,isActive:true,category:plan.category,language:plan.language,difficulty:plan.difficulty},
    }) : null;
    if (questionId && !selected) return Response.json({error:"Unknown question"},{status:404});
    const personal = !!await readConnection(session.user);
    const first = selected ? {text:selected.questionText,timeEstimate:selected.timeEstimate} :
      await selectNextQuestion({...plan,stack:plan.targetStack,userId});
    const allowanceMinutes = Math.min(durationMinutes ?? 60, practiceMinutes(personal));
    const saved = await prisma.$transaction(async tx => {
      const created = await tx.session.create({
        data: {
          ...plan, userId, allowanceMinutes, inputModality: outputModality,
          totalQuestions: allowanceMinutes === 5
            ? Math.min(plan.totalQuestions, plannedQuestions(plan.category, plan.difficulty, allowanceMinutes))
            : plan.totalQuestions,
          messages: { create: {
            role: "interviewer", content: first.text, messageType: "question",
            questionIndex: 1, timeEstimate: first.timeEstimate,
          } },
        },
        select: { id: true },
      });
      // Admission is last. A denied start rolls back both session and prompt.
      if (await reserveUsage(userId,personal ? "personalStarts" : "starts")) throw new StartLimit();
      return created;
    });
    return Response.json({sessionId:saved.id},{status:201});
  } catch (error) {
    if (error instanceof StartLimit) return Response.json({error:"Session limit reached"},{status:429});
    return Response.json({error:"Unable to start practice"},{status:error instanceof PracticeQuota ? 429 : 503});
  }
}
