begin;
do $$
declare
  a uuid;
  b uuid;
  chat_id uuid;
  i uuid;
  t timestamptz;
begin
  select id into strict i from interviews where "userId" not in (select owner_id from interview_time_exemptions) and coalesce("timeLimitMinutes",5)>=5 limit 1;
  insert into sessions ("interviewId","modeUsed",status) values(i,'VOICE','IN_PROGRESS') returning id into a;
  insert into sessions ("interviewId","modeUsed",status) values(i,'VOICE','IN_PROGRESS') returning id into b;
  if interview_clock(a) not between 299000 and 300000 then raise exception 'duration'; end if;
  select interview_deadline into t from sessions where id=a;
  perform interview_clock(a);
  if (select interview_deadline from sessions where id=a) <> t then raise exception 'reset'; end if;
  insert into messages ("sessionId",role,"contentType",content) values (b,'USER','TEXT','Synthetic response');
  update sessions set interview_deadline=now()-interval '45 seconds' where id in (a,b);
  if interview_clock(a)<>0 then raise exception 'expiry'; end if;
  perform expire_interviews();
  if not exists(select from sessions where id=a and status='ABANDONED' and voice_report_next_at is null) then raise exception 'empty report'; end if;
  if not exists(select from sessions where id=b and status='COMPLETED' and voice_report_next_at is not null) then raise exception 'report queue'; end if;
  insert into sessions ("interviewId","modeUsed",status) values(i,'CHAT','IN_PROGRESS') returning id into chat_id;
  update sessions set interview_deadline=now()+interval '5 minutes' where id=chat_id;
  update sessions set interview_clock_started_at=now()-interval '6 minutes',
    interview_deadline=now()-interval '1 minute' where id=chat_id;
  insert into messages ("sessionId",role,"contentType",content) values(chat_id,'USER','TEXT','Synthetic chat answer');
  perform expire_interviews();
  if not exists(select from sessions where id=chat_id and status='COMPLETED' and "totalDurationSeconds"=300 and voice_report_next_at is not null) then
    raise exception 'timed chat duration or report queue';
  end if;
end $$;
rollback;
