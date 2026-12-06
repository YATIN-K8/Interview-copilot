alter table public.interviewer_interviews add column if not exists manual_launch_id uuid;
create unique index if not exists interviewer_manual_launch
  on public.interviewer_interviews(meet_host_user_id, manual_launch_id)
  where manual_launch_id is not null;

create or replace function public.reserve_manual_human_interview(
  p_host uuid, p_launch uuid, p_title text, p_role text, p_jd text,
  p_rubric jsonb, p_candidate text, p_email text
) returns jsonb language plpgsql set search_path = public as $$
declare
  interview interviewer_interviews;
  project_id uuid;
  role_id uuid;
  candidate_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_host::text || ':' || p_launch::text, 0));
  select * into interview from interviewer_interviews
    where meet_host_user_id = p_host and manual_launch_id = p_launch;
  if found then
    select c.role_id, r.project_id into role_id, project_id from interviewer_candidates c
      join interviewer_roles r on r.id = c.role_id where c.id = interview.candidate_id;
  else
    insert into interviewer_projects(name, company, headcount, org_id)
      values (p_title, 'Antifirm', 1, p_host) returning id into project_id;
    insert into interviewer_roles(project_id, title, jd_raw, role_category, rubric)
      values (project_id, p_role, p_jd, coalesce(p_rubric->>'role_category', 'technical'), p_rubric)
      returning id into role_id;
    insert into interviewer_candidates(role_id, name, email, source)
      values (role_id, p_candidate, p_email, 'antifirm_ai') returning id into candidate_id;
    insert into interviewer_interviews(candidate_id, meet_host_user_id, manual_launch_id, status, scheduled_at)
      values (candidate_id, p_host, p_launch, 'in_progress', now()) returning * into interview;
  end if;
  return jsonb_build_object('interview', to_jsonb(interview), 'projectId', project_id, 'roleId', role_id);
end;
$$;
revoke all on function public.reserve_manual_human_interview(uuid, uuid, text, text, text, jsonb, text, text) from public, anon, authenticated;
grant execute on function public.reserve_manual_human_interview(uuid, uuid, text, text, text, jsonb, text, text) to service_role;
