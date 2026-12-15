-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "antifirm_practice";

-- CreateTable
CREATE TABLE "antifirm_practice"."UserSettings" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "uiLanguage" TEXT NOT NULL DEFAULT 'en',
    "questionLanguage" TEXT NOT NULL DEFAULT 'en',
    "defaultDifficulty" TEXT NOT NULL DEFAULT 'mid',
    "defaultCategories" TEXT[] DEFAULT ARRAY['technical', 'coding', 'system_design', 'behavioral']::TEXT[],
    "targetStack" TEXT[] DEFAULT ARRAY['angular', 'spring_boot', 'postgresql']::TEXT[],
    "outputModality" TEXT NOT NULL DEFAULT 'text',
    "voiceSpeed" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "avatarCharacter" TEXT NOT NULL DEFAULT 'professional',

    CONSTRAINT "UserSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "antifirm_practice"."Session" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "isDemo" BOOLEAN NOT NULL DEFAULT false,
    "category" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "targetStack" TEXT[],
    "language" TEXT NOT NULL DEFAULT 'en',
    "inputModality" TEXT NOT NULL DEFAULT 'text',
    "feedbackMode" TEXT NOT NULL DEFAULT 'live',
    "timerEnabled" BOOLEAN NOT NULL DEFAULT true,
    "totalQuestions" INTEGER NOT NULL,
    "completedAt" TIMESTAMP(3),
    "score" DOUBLE PRECISION,
    "duration" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "antifirm_practice"."SessionMessage" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "codeContent" TEXT,
    "messageType" TEXT NOT NULL DEFAULT 'message',
    "questionIndex" INTEGER,
    "score" DOUBLE PRECISION,
    "criteria" JSONB,
    "feedback" TEXT,
    "modelAnswer" TEXT,
    "audioUrl" TEXT,
    "aiLatencyMs" INTEGER,
    "timeEstimate" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SessionMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "antifirm_practice"."Bookmark" (
    "id" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "messageId" TEXT NOT NULL,
    "notes" TEXT,
    "reviewCount" INTEGER NOT NULL DEFAULT 0,
    "nextReviewAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bookmark_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "antifirm_practice"."QuestionBank" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL,
    "tags" TEXT[],
    "language" TEXT NOT NULL DEFAULT 'en',
    "questionText" TEXT NOT NULL,
    "hints" TEXT[],
    "modelAnswer" TEXT,
    "evaluationCriteria" TEXT[],
    "timeEstimate" INTEGER NOT NULL DEFAULT 180,
    "codeTemplate" TEXT,
    "testCases" JSONB,
    "codeLanguage" TEXT,
    "constraints" JSONB,
    "timesServed" INTEGER NOT NULL DEFAULT 0,
    "avgScore" DOUBLE PRECISION,
    "source" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuestionBank_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserSettings_userId_key" ON "antifirm_practice"."UserSettings"("userId");

-- CreateIndex
CREATE INDEX "Session_userId_createdAt_idx" ON "antifirm_practice"."Session"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SessionMessage_sessionId_createdAt_idx" ON "antifirm_practice"."SessionMessage"("sessionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Bookmark_messageId_key" ON "antifirm_practice"."Bookmark"("messageId");

-- CreateIndex
CREATE INDEX "Bookmark_userId_nextReviewAt_idx" ON "antifirm_practice"."Bookmark"("userId", "nextReviewAt");

-- CreateIndex
CREATE INDEX "QuestionBank_category_difficulty_language_idx" ON "antifirm_practice"."QuestionBank"("category", "difficulty", "language");

-- CreateIndex
CREATE INDEX "QuestionBank_tags_idx" ON "antifirm_practice"."QuestionBank"("tags");

-- CreateIndex
CREATE UNIQUE INDEX "QuestionBank_language_questionText_key" ON "antifirm_practice"."QuestionBank"("language", "questionText");

-- AddForeignKey
ALTER TABLE "antifirm_practice"."SessionMessage" ADD CONSTRAINT "SessionMessage_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "antifirm_practice"."Session"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "antifirm_practice"."Bookmark" ADD CONSTRAINT "Bookmark_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "antifirm_practice"."SessionMessage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

REVOKE ALL ON SCHEMA antifirm_practice FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA antifirm_practice FROM PUBLIC, anon, authenticated;
ALTER TABLE antifirm_practice."Session" ADD FOREIGN KEY ("userId") REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE antifirm_practice."UserSettings" ADD FOREIGN KEY ("userId") REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE antifirm_practice."Bookmark" ADD FOREIGN KEY ("userId") REFERENCES auth.users(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX practice_once ON antifirm_practice."SessionMessage" ("sessionId", "questionIndex", "messageType")
WHERE "messageType" IN ('message', 'question', 'evaluation');
