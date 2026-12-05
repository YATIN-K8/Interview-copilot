-- Keep legacy records and derive ownership only where the existing room identifies one host.
with hosts as (
  select r.project_id, min(i.meet_host_user_id::text)::uuid as host_id
  from public.interviewer_roles r
  join public.interviewer_candidates c on c.role_id = r.id
  join public.interviewer_interviews i on i.candidate_id = c.id
  where i.meet_host_user_id is not null
  group by r.project_id
  having count(distinct i.meet_host_user_id) = 1
)
update public.interviewer_projects p set org_id = hosts.host_id
from hosts where p.id = hosts.project_id and p.org_id is null;

alter table public.interviewer_projects enable row level security;
alter table public.interviewer_roles enable row level security;
alter table public.interviewer_candidates enable row level security;
alter table public.interviewer_interviews enable row level security;
alter table public.interviewer_events enable row level security;

-- Serialize starts without deleting historical interviews.
create function public.start_human_interview(
  candidate uuid, started_at timestamptz, initial_flags jsonb, initial_transcript text
) returns public.interviewer_interviews
language plpgsql set search_path = public as $$
declare
  room public.interviewer_interviews;
begin
  perform pg_advisory_xact_lock(hashtextextended(candidate::text, 0));
  select * into room from public.interviewer_interviews
    where candidate_id = candidate order by created_at desc, id desc limit 1;
  if found then return room; end if;
  insert into public.interviewer_interviews(candidate_id, status, scheduled_at, interviewer_flags, transcript)
    values (candidate, 'in_progress', started_at, initial_flags, initial_transcript)
    returning * into room;
  return room;
end;
$$;
revoke all on function public.start_human_interview(uuid, timestamptz, jsonb, text) from public, anon, authenticated;
grant execute on function public.start_human_interview(uuid, timestamptz, jsonb, text) to service_role;
notify pgrst, 'reload schema';
