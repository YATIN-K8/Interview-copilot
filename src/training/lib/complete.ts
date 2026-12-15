import type { Prisma, Session } from "@prisma/client";

export async function closePractice(tx: Prisma.TransactionClient, run: Session) {
  // Match the row lock used by answer and follow-up transactions.
  const locked = await tx.session.updateMany({
    where: { id: run.id, userId: run.userId, completedAt: null },
    data: { timerEnabled: run.timerEnabled },
  });
  if (!locked.count) {
    const saved = await tx.session.findFirst({
      where: { id: run.id, userId: run.userId }, select: { score: true },
    });
    return saved?.score ?? null;
  }
  const grades = await tx.sessionMessage.findMany({where:{sessionId:run.id,messageType:"evaluation",score:{not:null}}});
  if (!grades.length) return null;
  const score = Math.round(grades.reduce((sum,row)=>sum+row.score!,0)/grades.length);
  const saved = await tx.session.updateMany({where:{id:run.id,userId:run.userId,completedAt:null},
    data:{completedAt:new Date(),score,duration:Math.min(run.allowanceMinutes*60,Math.max(0,Math.floor((Date.now()-run.createdAt.getTime())/1000)))}});
  if (!saved.count) throw new Error("Practice already finished");
  const weak = await tx.sessionMessage.findMany({where:{sessionId:run.id,messageType:"question",
    questionIndex:{in:grades.filter(row=>row.score! < 70).map(row=>row.questionIndex!)}}});
  if (weak.length) await tx.bookmark.createMany({data:weak.map(q=>({
    userId:run.userId,messageId:q.id,nextReviewAt:new Date(),notes:"Review this answer again",
  })),skipDuplicates:true});
  return score;
}
