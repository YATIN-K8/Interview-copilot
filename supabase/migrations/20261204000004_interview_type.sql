ALTER TABLE public.interviews ADD COLUMN "interviewType" text NOT NULL DEFAULT 'AI INTERVIEW'
  CHECK ("interviewType" IN ('AI INTERVIEW','HUMAN INTERVIEW'));
-- A room can be provisioned speculatively. Actual human interview activity identifies past selections.
UPDATE public.interviews i SET "interviewType" = 'HUMAN INTERVIEW'
FROM public.interviewer_interviews h WHERE h.source_interview_id = i.id
AND (h.meet_report IS NOT NULL OR h.status = 'completed' OR nullif(trim(h.transcript),'') IS NOT NULL);
NOTIFY pgrst, 'reload schema';
