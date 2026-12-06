create or replace function public.save_voice_progress(
  p_session_id uuid, p_question_id uuid, p_messages jsonb, p_timestamp timestamptz
)
returns void language plpgsql set search_path = public as $$
begin
  perform 1 from sessions where id = p_session_id and status = 'IN_PROGRESS' for update;
  if not found then
    raise exception 'Interview session is unavailable';
  end if;

  insert into messages (id, "sessionId", role, content, "contentType", "questionId", "wordCount", transcription, "timestamp")
  select m.id, p_session_id, m.role, m.content, 'TEXT', m."questionId", m."wordCount", m.transcription,
         coalesce(m."timestamp", p_timestamp)
  from jsonb_to_recordset(p_messages) as m(
    id uuid, role "MessageRole", content text, "questionId" uuid, "wordCount" int,
    transcription text, "timestamp" timestamptz
  )
  on conflict (id) do nothing;

  update sessions set "currentQuestionId" = coalesce(p_question_id, "currentQuestionId"),
                      "lastActivityAt" = greatest("lastActivityAt", p_timestamp)
  where id = p_session_id;
end;
$$;
revoke all on function public.save_voice_progress(uuid, uuid, jsonb, timestamptz) from public, anon, authenticated;
grant execute on function public.save_voice_progress(uuid, uuid, jsonb, timestamptz) to service_role;
