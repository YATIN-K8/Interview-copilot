-- Retain historical references while retiring the Spanish practice library.
UPDATE antifirm_practice."QuestionBank"
SET "isActive" = false
WHERE language = 'es' AND "isActive";
UPDATE antifirm_practice."UserSettings"
SET "uiLanguage" = 'en', "questionLanguage" = 'en'
WHERE "uiLanguage" = 'es' OR "questionLanguage" = 'es';
