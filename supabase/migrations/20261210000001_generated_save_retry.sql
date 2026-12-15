-- An interrupted response may be retried after the first transaction has committed.
alter table public.interviews add column "generatedRequestId" uuid;
create unique index interviews_generated_request on public.interviews("userId", "generatedRequestId") where "generatedRequestId" is not null;

create function public.save_generated_interview_once(actor uuid, target uuid, request_id uuid, template jsonb, items jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  existing public.interviews;
  result jsonb;
  caller_role public."MemberRole";
begin
  caller_role := public.workspace_project_role(actor, target);
  if caller_role is null or caller_role = 'VIEWER' or request_id is null then
    raise exception 'Project editing permission required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text || request_id::text,0));
  select * into existing from public.interviews where "userId" = actor and "generatedRequestId" = request_id;
  if found then
    if existing."projectId" is distinct from target then
      raise exception 'Different project' using errcode = '42501';
    end if;
    return to_jsonb(existing) || jsonb_build_object(
      'questions',coalesce((select jsonb_agg(to_jsonb(q) order by q."order") from public.questions q where q."interviewId" = existing.id),'[]'::jsonb),
      'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id)) from public.sessions s where s."interviewId" = existing.id),'[]'::jsonb),
      '_count',jsonb_build_object('sessions',(select count(*) from public.sessions where "interviewId" = existing.id)));
  end if;
  result := public.save_generated_interview(actor,target,template,items);
  update public.interviews set "generatedRequestId" = request_id where id = (result->>'id')::uuid;
  return result;
end $$;
revoke all on function public.save_generated_interview_once(uuid,uuid,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.save_generated_interview_once(uuid,uuid,uuid,jsonb,jsonb) to service_role;
