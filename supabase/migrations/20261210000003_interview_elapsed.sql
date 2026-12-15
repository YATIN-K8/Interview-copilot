alter table public.sessions add column interview_clock_started_at timestamptz;

create function public.measure_interview_duration() returns trigger
language plpgsql set search_path = public as $$
begin
  if old.interview_deadline is null and new.interview_deadline is not null then
    new.interview_clock_started_at := statement_timestamp();
  end if;
  if new.status in ('COMPLETED','ABANDONED') and new.interview_clock_started_at is not null then
    new."totalDurationSeconds" := greatest(0,round(extract(epoch from
        least(new."completedAt", new.interview_deadline) - new.interview_clock_started_at))::int);
  end if;
  return new;
end $$;
create trigger measure_interview_duration before update of interview_deadline,status,"totalDurationSeconds"
on public.sessions for each row execute function public.measure_interview_duration();
