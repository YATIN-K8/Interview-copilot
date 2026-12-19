import { problems } from "@/training/lib/coding/problems.mjs";
import { redirect } from "next/navigation";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { QuestionLibrary } from "@/training/components/QuestionLibrary";

export default async function Questions() {
  const session = await auth();
  if (!session) redirect("/login");
  const [questions, settings] = await Promise.all([
    prisma.questionBank.findMany({
      where: { isActive: true, language: "en" },
      orderBy: { questionText: "asc" },
      select: {
        id: true,
        questionText: true,
        category: true,
        difficulty: true,
        tags: true,
        language: true,
      },
    }),
    prisma.userSettings.findUnique({ where: { userId: session.user.id } }),
  ]);
  const editors = new Map(problems.map((p) => [p.sourceId, p.fn]));
  const items = (process.env.JUDGE0_TLS || process.env.JUDGE0_LOCAL_TOKEN)
    ? questions.map((q) => ({ ...q, codingKey: editors.get(q.id) }))
    : questions;
  return (
    <QuestionLibrary
      questions={items}
      saved={
        settings?.savedQuestions.filter((id) =>
          questions.some((q) => q.id === id),
        ) ?? []
      }
      voice={settings?.outputModality === "voice"}
    />
  );
}
