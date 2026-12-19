-- Practice uses Prisma's updatedAt and two counters. Never grant edits to question content.
DO $$
BEGIN
  IF to_regrole('antifirm_practice_app') IS NOT NULL
     AND to_regclass('antifirm_practice."QuestionBank"') IS NOT NULL THEN
    GRANT UPDATE ("timesServed", "avgScore", "updatedAt")
      ON antifirm_practice."QuestionBank" TO antifirm_practice_app;
  END IF;
END $$;
