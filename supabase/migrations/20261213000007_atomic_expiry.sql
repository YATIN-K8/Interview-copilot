-- Keep the clock's grace period and use the same answer check as manual completion.
create or replace function public.expire_interviews() returns void
language plpgsql set search_path = '' as $$
declare
  due record;
  first_message timestamptz;
begin
  for due in
    select id, interview_deadline, "startedAt" from public.sessions
    where status='IN_PROGRESS' and interview_deadline < now() - interval '30 seconds'
    for update skip locked
  loop
    select min("timestamp") into first_message from public.messages where "sessionId"=due.id;
    perform public.finish_interview_once(due.id, due.interview_deadline,
      greatest(0, extract(epoch from due.interview_deadline -
        coalesce(first_message, due."startedAt"))::int));
  end loop;
end $$;
revoke all on function public.expire_interviews() from public, anon, authenticated;
