-- Candidate sessions and room media are accessed through scoped server handlers.
DROP POLICY IF EXISTS "Session participants can update own session" ON public.sessions;
DROP POLICY IF EXISTS "Anyone can create sessions for public interviews" ON public.sessions;
DROP POLICY IF EXISTS "Anyone can insert messages into active sessions" ON public.messages;
DROP POLICY IF EXISTS "Candidates readable by owner or invite token" ON public.candidates;
DROP POLICY IF EXISTS "Interview owners can read candidates" ON public.candidates;
CREATE POLICY "Interview owners can read candidates" ON public.candidates FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.interviews i WHERE i.id = candidates."interviewId" AND i."userId" = (SELECT auth.uid())));

DROP POLICY IF EXISTS "Authenticated users can upload whiteboards" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read whiteboards" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload recordings" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read recordings" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload screenshots" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read screenshots" ON storage.objects;

-- RPCs handling privileged session creation are used only after server-side admission.
DO $$
DECLARE proc regprocedure;
BEGIN
  FOR proc IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON p.pronamespace = n.oid
              WHERE n.nspname = 'public' AND p.proname IN ('create_interview_session', 'create_invite_session')
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', proc);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', proc);
  END LOOP;
END $$;
