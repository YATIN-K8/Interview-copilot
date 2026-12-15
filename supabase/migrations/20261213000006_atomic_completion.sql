begin;

-- Serialize all answer writers with completion, including legacy direct inserts.
create function public.lock_answer_session() returns trigger language plpgsql set search_path='' as $$
begin
  -- Compatible with foreign-key checks from other answers in flight.
  perform 1 from public.sessions where id=new."sessionId" and status='IN_PROGRESS' for no key update;
  if not found then raise exception 'Session already closed' using errcode='23514'; end if;
  return new;
end $$;
create trigger lock_answer_session after insert on public.messages
  for each row when (new.role='USER' and new."contentType"='TEXT')
  execute function public.lock_answer_session();

create function public.finish_interview_once(p_id uuid, p_end timestamptz, p_duration integer,
  p_start timestamptz default null, p_close_at timestamptz default null)
returns jsonb language plpgsql set search_path='' as $$
declare
  state public."SessionStatus";
begin
  select status into strict state from public.sessions where id=p_id for update;
  if state <> 'IN_PROGRESS' then
    return jsonb_build_object('won',false,'status',state);
  end if;
  if exists(select 1 from public.messages where "sessionId"=p_id and role='USER'
      and "contentType"='TEXT' and content ~ '[^[:space:]]') then
    state := 'COMPLETED';
  else
    state := 'ABANDONED';
  end if;
  update public.sessions s set status=state,"completedAt"=p_end,
    "startedAt"=coalesce(p_start,"startedAt"),"totalDurationSeconds"=p_duration,
    "activitySegments"=case when p_close_at is null then s."activitySegments" else
      coalesce((select jsonb_agg(case when elem->>'leftAt' is null then
        jsonb_set(elem,'{leftAt}',to_jsonb(p_close_at)) else elem end order by ord)
        from jsonb_array_elements(s."activitySegments") with ordinality as a(elem,ord)),'[]'::jsonb) end
    where id=p_id;
  return jsonb_build_object('won',true,'status',state);
end $$;

-- Append evidence and save its event in one transaction.
create function public.publish_interview_event(p_id uuid,p_type text,p_payload jsonb)
returns public.interviewer_events language plpgsql set search_path='' as $$
declare
  item public.interviewer_events;
  candidate uuid;
  speaker text := coalesce(p_payload->>'speaker','unknown');
  reason text := coalesce(p_payload->>'reason','other');
  excerpt text := coalesce(p_payload->>'transcript_snapshot','');
begin
  select candidate_id into strict candidate from public.interviewer_interviews where id=p_id for update;
  insert into public.interviewer_events(interview_id,event_type,payload)
    values(p_id,p_type,p_payload) returning * into item;
  if p_type='transcript_segment' and coalesce(p_payload->>'text','')<>'' then
    update public.interviewer_interviews set transcript=coalesce(transcript,'') ||
      upper(left(speaker,1)) || substr(speaker,2) || ': ' || (p_payload->>'text') || chr(10) where id=p_id;
  elsif p_type='interviewer_flag' then
    update public.interviewer_interviews set interviewer_flags=interviewer_flags ||
      jsonb_build_array(jsonb_build_object('question',coalesce(p_payload->>'question','General'),
        'reason',reason,'timestamp',coalesce(p_payload->>'timestamp',to_jsonb(now())#>>'{}'),
        'transcript_snapshot',excerpt)) where id=p_id;
    update public.interviewer_candidates set verification_flags=verification_flags ||
      jsonb_build_array(jsonb_build_object('source','interview_flag','reason',reason,
        'details','Flagged: ''' || excerpt || '''')) where id=candidate;
  end if;
  return item;
end $$;
revoke all on function public.lock_answer_session(),public.finish_interview_once(uuid,timestamptz,integer,timestamptz,timestamptz),
  public.publish_interview_event(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.finish_interview_once(uuid,timestamptz,integer,timestamptz,timestamptz),
  public.publish_interview_event(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
