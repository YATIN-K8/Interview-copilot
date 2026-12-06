-- Reserve the human room once, including when two tabs launch simultaneously.
alter table public.interviewer_interviews
  add column source_interview_id uuid unique references public.interviews(id) on delete set null;

create function public.reserve_human_interview(source_id uuid, host_id uuid, title text, brief text)
returns public.interviewer_interviews
language plpgsql set search_path = public as $$
declare
  room interviewer_interviews;
  project_id uuid;
  role_id uuid;
  candidate_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(source_id::text, 0));
  select * into room from interviewer_interviews where source_interview_id = source_id;
  if found then
    return room;
  end if;
  insert into interviewer_projects(name, company) values (title, 'Antifirm') returning id into project_id;
  insert into interviewer_roles(project_id, title, jd_raw, rubric) values
    (project_id, title, brief, jsonb_build_object('domain', title, 'jd_text', brief,
      'primary_segments', array['Technical / Domain Knowledge', 'Communication']))
    returning id into role_id;
  insert into interviewer_candidates(role_id, name, source)
    values (role_id, 'Candidate', 'antifirm_ai') returning id into candidate_id;
  insert into interviewer_interviews(candidate_id, source_interview_id, meet_host_user_id, status, scheduled_at)
    values (candidate_id, source_id, host_id, 'in_progress', now()) returning * into room;
  return room;
end;
$$;
revoke all on function public.reserve_human_interview(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.reserve_human_interview(uuid, uuid, text, text) to service_role;
notify pgrst, 'reload schema';
