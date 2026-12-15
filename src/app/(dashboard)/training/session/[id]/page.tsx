import { redirect } from "next/navigation";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { ChatContainer } from "@/training/components/session/ChatContainer";

export default async function SessionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const interviewSession = await prisma.session.findUnique({
    where: { id },
    include: {
      messages: {
        orderBy: [{ createdAt: "asc" },{id:"asc"}],
        include: { bookmark: { select: { id: true } } },
      },
    },
  });

  if (!interviewSession) {
    redirect("/training/dashboard");
  }

  {
    const session = await auth();
    if (!session?.user?.id) {
      redirect("/login");
    }
    if (interviewSession.userId !== session.user.id) {
      redirect("/training/dashboard");
    }
  }

  // Redirect to results if already completed
  if (interviewSession.completedAt) {
    redirect(`/training/session/${id}/results`);
  }

  const sessionData = {
    id: interviewSession.id,
    createdAt: interviewSession.createdAt.toISOString(),
    allowanceMinutes: interviewSession.allowanceMinutes,
    category: interviewSession.category,
    difficulty: interviewSession.difficulty,
    totalQuestions: interviewSession.totalQuestions,
    completedAt: null,
    score: interviewSession.score,
    feedbackMode: interviewSession.feedbackMode,
    timerEnabled: interviewSession.timerEnabled,
    inputModality: interviewSession.inputModality ?? "text",
    language: interviewSession.language ?? "en",
  };

  const messages = interviewSession.messages.filter(m => interviewSession.feedbackMode !== "silent" || m.messageType !== "evaluation").map(({ bookmark, ...m }) => ({
    id: m.id,
    role: m.role,
    content: m.content,
    codeContent: m.codeContent,
    messageType: m.messageType,
    questionIndex: m.questionIndex,
    score: m.score,
    criteria: m.criteria as Record<string, number> | null,
    feedback: m.feedback,
    modelAnswer: m.modelAnswer,
    createdAt: m.createdAt.toISOString(),
    bookmarkId: bookmark?.id ?? null,
    timeEstimate: m.timeEstimate,
  }));

  return <ChatContainer initialSession={sessionData} initialMessages={messages} />;
}
