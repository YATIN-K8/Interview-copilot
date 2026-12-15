create or replace function public.interview_clock(p_session uuid) returns integer
language plpgsql set search_path = public as $$
declare
  deadline timestamptz;
  minutes integer;
begin
  select s.interview_deadline, case when e.owner_id is null then
    least(case when b.fingerprint is not null then 30 else 5 end,i."timeLimitMinutes")
    else coalesce(i."timeLimitMinutes",60) end into deadline,minutes
  from sessions s join interviews i on i.id=s."interviewId"
  left join live_ai_bindings b on b.kind='voice' and b.run_id=s.id and b.owner_id=i."userId"
  left join interview_time_exemptions e on e.owner_id=i."userId"
  where s.id=p_session and s.status='IN_PROGRESS' for update of s;
  if not found then return 0; end if;
  if deadline is null then
    deadline := clock_timestamp()+make_interval(mins=>greatest(1,minutes));
    update sessions set interview_deadline=deadline where id=p_session;
  end if;
  return greatest(0,floor(extract(epoch from deadline-clock_timestamp())*1000))::integer;
end $$;
revoke all on function public.interview_clock(uuid) from public, anon, authenticated;
grant execute on function public.interview_clock(uuid) to service_role;

