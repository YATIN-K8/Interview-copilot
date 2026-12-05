CREATE TABLE IF NOT EXISTS public.interview_usage (
  scope text NOT NULL, feature text NOT NULL, ends_at timestamptz NOT NULL,
  used bigint NOT NULL CHECK (used >= 0), PRIMARY KEY (scope, feature, ends_at)
);
ALTER TABLE public.interview_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.interview_usage FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.interview_usage TO service_role;
CREATE INDEX IF NOT EXISTS interview_usage_expiry ON public.interview_usage (ends_at);
CREATE OR REPLACE FUNCTION public.reserve_interview_usage(
  p_scope text, p_feature text, p_limit integer, p_units integer, p_window integer
) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  expiry timestamptz := to_timestamp((floor(extract(epoch from now()) / p_window) + 1) * p_window);
  granted bigint;
BEGIN
  IF p_limit < 1 OR p_units < 1 OR p_window NOT IN (60, 3600, 86400) THEN RAISE EXCEPTION 'Invalid quota'; END IF;
  IF p_units <= p_limit THEN
    INSERT INTO public.interview_usage AS u (scope,feature,ends_at,used) VALUES (p_scope,p_feature,expiry,p_units)
    ON CONFLICT (scope,feature,ends_at) DO UPDATE SET used=u.used + excluded.used
      WHERE u.used + excluded.used <= p_limit RETURNING used INTO granted;
  END IF;
  IF granted IS NULL THEN RETURN greatest(1, ceil(extract(epoch from expiry - now()))::integer); END IF;
  DELETE FROM public.interview_usage WHERE ends_at < now() - interval '1 day';
  RETURN 0;
END $$;
REVOKE ALL ON FUNCTION public.reserve_interview_usage(text,text,integer,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_interview_usage(text,text,integer,integer,integer) TO service_role;
NOTIFY pgrst, 'reload schema';
