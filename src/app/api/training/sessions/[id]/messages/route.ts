import { practiceRemaining, includedMinutes } from "@/lib/ai/allowances";
import { readConnection } from "@/lib/ai/personal";
import { z } from "zod";
import { auth } from "@/training/lib/auth";
import { prisma } from "@/training/lib/db";
import { followUpPrompt, shouldProbe } from "@/training/lib/conversation";
import { askFollowUp, getAIProvider, PracticeQuota } from "@/training/lib/ai";
import { selectNextQuestion, updateQuestionBankScore } from "@/training/lib/questions";
import type { Question, SessionConfig } from "@/training/lib/ai/types";
import { closePractice } from "@/training/lib/complete";

export const maxDuration = 60;
const input = z.object({
  content: z.string().trim().max(8000),
  codeContent: z.string().max(16000).optional(),
  questionIndex: z.number().int().positive(),
  replyTo: z.string().max(100).optional(),
  finish: z.boolean().optional(),
  isClarification: z.boolean().default(false),
});

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await auth();
  if (!session) return Response.json({ error: "Sign in required" }, { status: 401 });
  const userId = session.user.id;
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Invalid answer" }, { status: 400 });
  const { content, codeContent, questionIndex, isClarification } = parsed.data;
  const run = await prisma.session.findFirst({
    where: { id, userId },
    include: {
      messages: {
        where: { messageType: { in: ["question", "voice_answer", "follow_up"] } },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!run) return Response.json({ error: "Practice not found" }, { status: 404 });
  const questions = run.messages.filter((m) => m.messageType === "question");
  const current = questions.at(-1);
  if (run.completedAt || !current || current.questionIndex !== questionIndex)
    return Response.json({ error: "This question is closed. Refresh the session." }, { status: 409 });

  const remaining = () => practiceRemaining(run.createdAt,run.allowanceMinutes);
  // Allow an in-flight recording to be transcribed and graded once. Never start another turn.
  const secondsLeft = remaining();
  const finalTurn = parsed.data.finish && parsed.data.replyTo && !isClarification && !codeContent;
  const inFlightVoice = secondsLeft > -30 && run.inputModality === "voice";
  if (secondsLeft <= 0 && (!finalTurn || (content && !inFlightVoice))) {
    return Response.json({error:"Practice time has ended. Finish to review saved answers."},{status:410});
  }
  if (run.allowanceMinutes > includedMinutes && !await readConnection(session.user)) {
    return Response.json({error:"Reconnect your personal provider before continuing."},{status:409});
  }
  const ai = getAIProvider();
  const base = { sessionId: id, questionIndex };
  const started = Date.now();
  try {
    const turns = run.messages.filter(
      (m) => m.questionIndex === questionIndex && m.messageType !== "question",
    );
    if (
      !content &&
      !(parsed.data.finish && parsed.data.replyTo && turns.length >= 2 && !isClarification)
    )
      return Response.json({ error: "Answer required" }, { status: 400 });
    const asked = turns.filter((m) => m.messageType === "follow_up").length;
    const replyTo = parsed.data.replyTo;
    if ((turns.length || replyTo) && (isClarification || replyTo !== (turns.at(-1) ?? current).id))
      return Response.json({ error: "This turn has already been answered." }, { status: 409 });
    const discussion = turns
      .map((m) => (m.role === "candidate" ? "Candidate: " : "Interviewer: ") + m.content)
      .join("\n\n");
    const elapsed = (Date.now() - run.createdAt.getTime()) / 1000;
    if (replyTo && !parsed.data.finish && remaining() > 10 && shouldProbe(asked, elapsed, run.totalQuestions)) {
      const follow = await askFollowUp(
        followUpPrompt(
          current.content,
          discussion,
          content,
          !shouldProbe(asked + 1, elapsed, run.totalQuestions),
        ),
      );
      const messages = await prisma.$transaction(async (tx) => {
        const locked = await tx.session.updateMany({
          where: { id, userId, completedAt: null },
          data: { timerEnabled: run.timerEnabled },
        });
        const latest = await tx.sessionMessage.findFirst({
          where: { sessionId: id, messageType: { in: ["question", "follow_up"] } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        });
        if (!locked.count || latest?.id !== replyTo) return null;
        const answer = await tx.sessionMessage.create({
          data: { ...base, role: "candidate", messageType: "voice_answer", content },
        });
        const probe = await tx.sessionMessage.create({
          data: {
            ...base,
            role: "interviewer",
            messageType: "follow_up",
            content: follow,
            createdAt: new Date(answer.createdAt.getTime() + 1),
            aiLatencyMs: Date.now() - started,
          },
        });
        return [answer, probe];
      });
      return messages
        ? Response.json({ messages, isComplete: false })
        : Response.json({ error: "Turn already saved" }, { status: 409 });
    }
    if (isClarification) {
      const clarification = await ai.answerClarification(current.content, content);
      const messages = await prisma.$transaction(async (tx) => {
        const active = await tx.session.updateMany({
          where: { id, userId, completedAt: null },
          data: { timerEnabled: run.timerEnabled },
        });
        if (!active.count) return null;
        const latest = await tx.sessionMessage.findFirst({
          where: { sessionId: id },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        });
        if (latest?.id !== current.id) return null;
        const candidate = await tx.sessionMessage.create({
          data: { ...base, role: "candidate", messageType: "clarification", content },
        });
        const reply = await tx.sessionMessage.create({
          data: {
            ...base,
            role: "interviewer",
            messageType: "clarification_answer",
            content: clarification,
            createdAt: new Date(candidate.createdAt.getTime() + 1),
            aiLatencyMs: Date.now() - started,
          },
        });
        return [candidate, reply];
      });
      if (!messages) return Response.json({ error: "Turn already closed" }, { status: 409 });
      return Response.json({ messages, isComplete: false });
    }
    const bank = await prisma.questionBank.findUnique({
      where: { language_questionText: { language: run.language, questionText: current.content } },
    });
    const question = {
      id: current.id,
      text: current.content,
      category: (bank?.category ?? run.category) as Question["category"],
      difficulty: run.difficulty as Question["difficulty"],
      evaluationCriteria: bank?.evaluationCriteria,
    };
    const fullAnswer = !content
      ? turns
          .slice(0, -1)
          .map((m) => (m.role === "candidate" ? "Candidate: " : "Interviewer: ") + m.content)
          .join("\n\n")
      : discussion
        ? discussion + "\n\nCandidate: " + content
        : content;
    const grade = await ai.evaluateResponse(question, fullAnswer, codeContent);
    const aiLatencyMs = Date.now() - started;
    const next =
      parsed.data.finish || remaining() <= 0 || questionIndex >= run.totalQuestions
        ? null
        : await selectNextQuestion({
            category: run.category as SessionConfig["category"],
            difficulty: question.difficulty,
            stack: run.targetStack,
            language: "en",
            userId,
            existingQuestions: questions.map((m) => m.content),
          });
    // Persist only after successful generation. Silent feedback stays server-side until completion.
    const result = await prisma.$transaction(async (tx) => {
      const active = await tx.session.updateMany({
        where: { id, userId, completedAt: null },
        data: { timerEnabled: run.timerEnabled },
      });
      if (!active.count) throw new Error("Closed");
      const latest = await tx.sessionMessage.findFirst({
        where: { sessionId: id, messageType: { in: ["question", "follow_up"] } },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      });
      if (latest?.id !== (replyTo ?? current.id)) throw new Error("Turn changed");
      const messages = [
        await tx.sessionMessage.create({
          data: { ...base, role: "candidate", messageType: "message", content: fullAnswer, codeContent },
        }),
      ];
      const evaluation = await tx.sessionMessage.create({
        data: {
          ...base,
          role: "interviewer",
          messageType: "evaluation",
          content: grade.feedback,
          feedback: grade.feedback,
          criteria: grade.criteria,
          score: grade.score,
          modelAnswer: grade.modelAnswer,
          aiLatencyMs,
        },
      });
      if (run.feedbackMode === "live") messages.push(evaluation);
      if (next)
        messages.push(
          await tx.sessionMessage.create({
            data: {
              sessionId: id,
              role: "interviewer",
              messageType: "question",
              content: next.text,
              questionIndex: questionIndex + 1,
              timeEstimate: next.timeEstimate,
            },
          }),
        );
      const finalScore = next ? undefined : await closePractice(tx, run);
      return { messages, isComplete: !next, finalScore };
    });
    await updateQuestionBankScore(current.content, grade.score).catch(() => undefined);
    return Response.json(result);
  } catch (error) {
    if (error instanceof PracticeQuota)
      return Response.json({ error: "Practice generation limit reached" }, { status: 429 });
    return Response.json(
      { error: "Could not save your answer. Refresh before retrying." },
      { status: 503 },
    );
  }
}
