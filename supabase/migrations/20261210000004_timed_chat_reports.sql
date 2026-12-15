create or replace function public.enqueue_voice_report() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'COMPLETED' and old.status <> 'COMPLETED' and new.summary is null
      and (new."modeUsed" = 'VOICE' or new.interview_deadline is not null) then
    new.voice_report_next_at := case when new."modeUsed" = 'VOICE' then now() + interval '3 minutes' else now() end;
  end if;
  return new;
end;
$$;
