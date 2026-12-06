alter table public.sessions add column if not exists voice_report_attempts integer not null default 0;
alter table public.sessions add column if not exists voice_report_next_at timestamptz;

create index if not exists sessions_pending_voice_reports
  on public.sessions (voice_report_next_at)
  where summary is null and voice_report_next_at is not null;

create or replace function public.enqueue_voice_report() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'COMPLETED' and old.status <> 'COMPLETED'
      and new."modeUsed" = 'VOICE' and new.summary is null then
    new.voice_report_next_at := now() + interval '3 minutes';
  end if;
  return new;
end;
$$;

create trigger enqueue_voice_report before update of status on public.sessions
  for each row execute function public.enqueue_voice_report();

create or replace function public.claim_voice_reports(p_limit int)
returns setof uuid language sql set search_path = public as $$
  with due as (
    select id from sessions where voice_report_next_at <= now()
      and summary is null and voice_report_attempts < 6
    order by voice_report_next_at limit greatest(0, least(p_limit, 10))
    for update skip locked
  )
  update sessions s set voice_report_attempts = s.voice_report_attempts + 1,
    voice_report_next_at = now() + make_interval(mins => 5 * (s.voice_report_attempts + 1))
  from due where s.id = due.id returning s.id;
$$;
revoke all on function public.claim_voice_reports(int) from public, anon, authenticated;
grant execute on function public.claim_voice_reports(int) to service_role;
