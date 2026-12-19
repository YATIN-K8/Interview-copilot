import { prisma } from "@/training/lib/db";
import { getAIProvider } from "@/training/lib/ai";
import type { Question, QuestionCategory, Difficulty, SessionConfig } from "@/training/lib/ai/types";
import { getDefaultTimeEstimate } from "./constants";

export interface SelectQuestionOptions {
  category: QuestionCategory | "mixed";
  difficulty: Difficulty;
  stack: string[];
  language: "en";
  userId?: string;
  existingQuestions?: string[];
}

/**
 * Smart question selector: bank first → AI fallback.
 *
 * Priority within the bank:
 *   1. Bookmarked questions due for spaced repetition review
 *   2. Unseen questions (least served first)
 *   3. AI-generated fallback if bank is exhausted
 */
export async function selectNextQuestion(
  options: SelectQuestionOptions
): Promise<Question> {
  const { category, difficulty, language, userId, existingQuestions = [] } = options;

  const { stack } = options;

  // 1. Try spaced repetition queue — skipped for demo/anonymous sessions
  if (userId) {
    const fromRepetition = await selectFromSpacedRepetition(
      userId,
      category,
      difficulty,
      language,
      existingQuestions,
      stack
    );
    if (fromRepetition) return fromRepetition;
  }

  // 2a. Try question bank — stack-matched first
  const fromBankWithStack = await selectFromBank(
    category,
    difficulty,
    language,
    existingQuestions,
    stack
  );
  if (fromBankWithStack) return fromBankWithStack;

  // 2b. Try question bank — any question in the category (stack-agnostic fallback)
  const fromBank = await selectFromBank(
    category,
    difficulty,
    language,
    existingQuestions
  );
  if (fromBank) return fromBank;

  // 3. Fallback to AI generation (respects the selected language)
  return selectFromAI(options);
}

async function selectFromSpacedRepetition(
  userId: string,
  category: QuestionCategory | "mixed",
  difficulty: Difficulty,
  language: string,
  existingQuestions: string[],
  stack: string[]
): Promise<Question | null> {
  // Find bookmarked questions that are due for review
  const bookmarks = await prisma.bookmark.findMany({
    where: {
      userId,
      OR: [{nextReviewAt: null},{nextReviewAt: { lte: new Date() }}],
      message: {
        messageType: "question",
        session: {
          ...(category !== "mixed" && { category }),
          difficulty, language,
          ...(stack.length ? { targetStack: { hasSome: stack } } : {}),
        },
      },
    },
    include: {
      message: {
        include: { session: true },
      },
    },
    orderBy: { nextReviewAt: "asc" },
    take: 5,
  });

  // Find the first one not already used in this session
  for (const bookmark of bookmarks) {
    const questionText = bookmark.message.content;
    if (!existingQuestions.includes(questionText)) {
      return {
        id: bookmark.message.id,
        text: questionText,
        category: bookmark.message.session.category as QuestionCategory,
        difficulty: bookmark.message.session.difficulty as Difficulty,
      };
    }
  }

  return null;
}

async function selectFromBank(
  category: QuestionCategory | "mixed",
  difficulty: Difficulty,
  language: string,
  existingQuestions: string[],
  stack?: string[]
): Promise<Question | null> {
  const where: Record<string, unknown> = {
    difficulty,
    language,
    isActive: true,
  };
  if (category !== "mixed") {
    where.category = category;
  }
  if (stack?.length) {
    where.tags = { hasSome: stack };
  }

  // Get least-served questions, pick one not already used in this session
  const candidates = await prisma.questionBank.findMany({
    where,
    orderBy: { timesServed: "asc" },
    take: 20,
  });

  const prompt = (q: typeof candidates[number]) => {
    if (stack?.includes("kotlin") && q.tags.includes("spring_boot"))
      return "Assume a Spring Boot service written in Kotlin. " + q.questionText;
    if (stack?.includes("design-patterns") && q.category === "system_design")
      return q.questionText + " Which design pattern would you apply, and what trade-off would it introduce?";
    return q.questionText;
  };
  const eligible = candidates.filter(q => !existingQuestions.includes(q.questionText) && !existingQuestions.includes(prompt(q)));
  const leastServed = eligible.filter(q => q.timesServed === eligible[0]?.timesServed);
  const question = leastServed[Math.floor(Math.random() * leastServed.length)];

  if (!question) return null;

  // A read-only catalog must still be usable when telemetry cannot be written.
  await prisma.questionBank.update({
    where: { id: question.id },
    data: { timesServed: { increment: 1 } },
    select: { id: true },
  }).catch(() => console.warn("Practice question usage counter unavailable"));

  return {
    id: question.id,
    text: prompt(question),
    category: question.category as QuestionCategory,
    difficulty: question.difficulty as Difficulty,
    hints: question.hints.length > 0 ? question.hints : undefined,
    modelAnswer: question.modelAnswer ?? undefined,
    codeTemplate: question.codeTemplate ?? undefined,
    codeLanguage: question.codeLanguage ?? undefined,
    timeEstimate: question.timeEstimate || getDefaultTimeEstimate(question.category, question.difficulty),
  };
}

async function selectFromAI(options: SelectQuestionOptions): Promise<Question> {
  const config: SessionConfig = {
    count: 1,
    category: options.category as SessionConfig["category"],
    difficulty: options.difficulty,
    stack: options.stack,
    language: options.language,
    existingQuestions: options.existingQuestions,
  };

  const ai = getAIProvider();
  const questions = await ai.generateQuestions(config);

  const question = questions[0];
  if (!question) throw new Error("No question available");
  if (!question.timeEstimate) {
    question.timeEstimate = getDefaultTimeEstimate(question.category, question.difficulty);
  }

  return question;
}

/**
 * Update the average score for a question bank entry after evaluation.
 * Matches by question text since we don't store a FK to QuestionBank.
 */
export async function updateQuestionBankScore(
  questionText: string,
  score: number
): Promise<void> {
  const question = await prisma.questionBank.findFirst({
    where: { questionText },
    select: { id: true, avgScore: true, timesServed: true },
  });

  if (!question) return; // AI-generated question, not in bank

  // Running average: newAvg = ((oldAvg * (n-1)) + score) / n
  const n = question.timesServed || 1;
  const oldAvg = question.avgScore ?? score;
  const newAvg = ((oldAvg * (n - 1)) + score) / n;

  await prisma.questionBank.update({
    where: { id: question.id },
    data: { avgScore: newAvg },
  });
}
