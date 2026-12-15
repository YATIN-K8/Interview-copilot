ALTER TABLE antifirm_practice."UserSettings" ADD COLUMN "savedQuestions" text[] NOT NULL DEFAULT '{}';
ALTER TABLE antifirm_practice."UserSettings" ADD COLUMN "feedbackMode" text NOT NULL DEFAULT 'live';
