import { problems } from "@/training/lib/coding/problems.mjs";
import { redirect } from "next/navigation";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { BookmarksClient } from "@/training/components/bookmarks/BookmarksClient";

export default async function BookmarksPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const bookmarks = await prisma.bookmark.findMany({
    where: { userId: session.user.id },
    include: {
      message: {
        select: {
          id: true,
          content: true,
          questionIndex: true,
          sessionId: true,
          session: {
            select: { id: true, category: true, difficulty: true, createdAt: true },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // Batch-fetch evaluation scores (avoid N+1)
  const pairs = bookmarks
    .filter((b) => b.message.questionIndex !== null)
    .map((b) => ({ sessionId: b.message.sessionId, questionIndex: b.message.questionIndex! }));

  const evaluations =
    pairs.length > 0
      ? await prisma.sessionMessage.findMany({
          where: {
            OR: pairs.map((p) => ({
              sessionId: p.sessionId,
              messageType: "evaluation",
              questionIndex: p.questionIndex,
            })),
          },
          select: { sessionId: true, questionIndex: true, score: true, modelAnswer: true },
        })
      : [];

  const data = bookmarks.map((b) => {
    const eval_ = evaluations.find(
      (e) => e.sessionId === b.message.sessionId && e.questionIndex === b.message.questionIndex
    );
    return { ...b, score: eval_?.score ?? null, modelAnswer: eval_?.modelAnswer ?? null };
  });

  const settings = await prisma.userSettings.findUnique({
    where: { userId: session.user.id }, select: { savedQuestions: true },
  });
  const ids = settings?.savedQuestions ?? [];
  const bank = ids.length ? await prisma.questionBank.findMany({
    where: { id: { in: ids }, language: "en", isActive: true },
    select: { id: true, questionText: true, category: true, difficulty: true, tags: true, language: true },
    orderBy: { questionText: "asc" },
  }) : [];
  const editors = new Map(problems.map(p => [p.sourceId, p.fn]));
  const savedBank = bank.map(q => ({ ...q, codingKey: process.env.JUDGE0_LOCAL_TOKEN || process.env.JUDGE0_TLS ? editors.get(q.id) : undefined }));
  return <BookmarksClient bookmarks={data} savedBank={savedBank} />;
}
