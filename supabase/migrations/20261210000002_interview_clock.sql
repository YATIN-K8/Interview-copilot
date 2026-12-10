create table public.interview_time_exemptions (
  owner_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.interview_time_exemptions enable row level security;
revoke all on public.interview_time_exemptions from public, anon, authenticated;
alter table public.sessions add column interview_deadline timestamptz;
create index sessions_due on public.sessions(interview_deadline) where status='IN_PROGRESS' and interview_deadline is not null;

create function public.interview_clock(p_session uuid) returns integer
language plpgsql set search_path = public as $$
declare
  deadline timestamptz;
  minutes integer;
begin
  select s.interview_deadline, case when e.owner_id is null then least(5,i."timeLimitMinutes")
    else coalesce(i."timeLimitMinutes",60) end into deadline,minutes
  from sessions s join interviews i on i.id=s."interviewId"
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

create function public.expire_interviews() returns void language sql set search_path = public as $$
  update sessions s set status=(case when exists (
    select 1 from messages m where m."sessionId"=s.id and m.role='USER'
      and m."contentType"='TEXT' and btrim(m.content)<>''
  ) then 'COMPLETED' else 'ABANDONED' end)::public."SessionStatus",
  "completedAt"=interview_deadline,
  "totalDurationSeconds"=greatest(0,extract(epoch from interview_deadline-coalesce(
    (select min(m."timestamp") from messages m where m."sessionId"=s.id),s."startedAt"))::int)
  where status='IN_PROGRESS' and interview_deadline < now()-interval '30 seconds';
$$;
revoke all on function public.expire_interviews() from public, anon, authenticated;
do $$ begin
 if exists(select from pg_extension where extname='pg_cron') then
   perform cron.schedule('antifirm-expire-interviews','* * * * *','select public.expire_interviews()');
 end if;
end $$;

