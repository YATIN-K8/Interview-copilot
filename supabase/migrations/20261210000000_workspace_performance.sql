-- Service-only queries. The server supplies the authenticated principal.
create function public.workspace_project_role(actor uuid, target uuid)
returns public."MemberRole" language sql stable security invoker set search_path = '' as $$
  select least(m.role, coalesce(pm.role, m.role))
  from public.projects p
  join public.organization_members m on m."workspaceId" = p."organizationId" and m."userId" = actor
  left join public.project_members pm on pm."projectId" = p.id and pm."userId" = actor
  where p.id = target and (pm.id is not null or not exists
    (select 1 from public.project_members restricted where restricted."projectId" = target))
$$;

create function public.workspace_projects(actor uuid, target_org uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(p) || jsonb_build_object('_count', jsonb_build_object(
    'interviews', (select count(*) from public.interviews i where i."projectId" = p.id),
    'sessions', (select count(*) from public.sessions s join public.interviews i on i.id = s."interviewId" where i."projectId" = p.id)
  )) order by p."createdAt", p.id), '[]'::jsonb)
  from public.projects p where p."organizationId" = target_org
    and public.workspace_project_role(actor, p.id) is not null
$$;

create function public.workspace_bootstrap(actor uuid, preferred uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with memberships as (
    select o.*, m.role, m."joinedAt" from public.organization_members m
    join public.organizations o on o.id = m."workspaceId" where m."userId" = actor
  ), selected as (
    select id from memberships order by (id = preferred) desc, "joinedAt", id limit 1
  )
  select jsonb_build_object('orgs', coalesce((select jsonb_agg(to_jsonb(m) - 'joinedAt' order by "joinedAt", id) from memberships m), '[]'::jsonb),
    'organizationId', (select id from selected), 'projects', public.workspace_projects(actor, (select id from selected)))
$$;

create function public.save_generated_interview(actor uuid, target uuid, template jsonb, items jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  saved public.interviews;
  saved_questions jsonb;
begin
  if public.workspace_project_role(actor, target) is null
     or public.workspace_project_role(actor, target) = 'VIEWER' then
    raise exception 'Project editing permission required' using errcode = '42501';
  end if;
  if jsonb_typeof(items) is distinct from 'array' or jsonb_array_length(items) not between 1 and 100 then
    raise exception 'Invalid question count' using errcode = '22023';
  end if;
  insert into public.interviews ("projectId","userId","requireInvite",title,description,objective,"assessmentCriteria","chatEnabled","voiceEnabled","videoEnabled",language,"aiTone","aiName","followUpDepth","antiCheatingEnabled","timeLimitMinutes")
    select target, actor, true, t.title,t.description,t.objective,t."assessmentCriteria",t."chatEnabled",t."voiceEnabled",t."videoEnabled",t.language,t."aiTone",t."aiName",t."followUpDepth",t."antiCheatingEnabled",t."timeLimitMinutes"
    from jsonb_populate_record(null::public.interviews, template) t returning * into saved;
  with inserted as (
    insert into public.questions ("interviewId","order",text,type,description,"timeLimitSeconds","isRequired",options,"followUpPrompts","starterCode")
      select saved.id, item.ordinality - 1, q.text,q.type,q.description,q."timeLimitSeconds",q."isRequired",q.options,q."followUpPrompts",q."starterCode"
      from jsonb_array_elements(items) with ordinality item(value, ordinality)
      cross join lateral jsonb_populate_record(null::public.questions, item.value) q returning *
  ) select jsonb_agg(to_jsonb(inserted) order by "order") into saved_questions from inserted;
  return to_jsonb(saved) || jsonb_build_object('questions',saved_questions,'sessions','[]'::jsonb,'_count',jsonb_build_object('sessions',0));
end $$;

revoke all on function public.workspace_project_role(uuid,uuid), public.workspace_projects(uuid,uuid), public.workspace_bootstrap(uuid,uuid), public.save_generated_interview(uuid,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.workspace_project_role(uuid,uuid), public.workspace_projects(uuid,uuid), public.workspace_bootstrap(uuid,uuid), public.save_generated_interview(uuid,uuid,jsonb,jsonb) to service_role;

create function public.accessible_workspace_project_ids(actor uuid, targets uuid[])
returns uuid[] language sql stable security invoker set search_path = '' as $$
  select coalesce(array_agg(id), '{}'::uuid[]) from unnest(targets) id
  where public.workspace_project_role(actor, id) is not null
$$;
revoke all on function public.accessible_workspace_project_ids(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.accessible_workspace_project_ids(uuid,uuid[]) to service_role;
create function public.workspace_usage(actor uuid, target_org uuid, target_project uuid,
    period_start timestamptz, period_end timestamptz, offset_minutes integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with projects as materialized (
    select p.id from public.projects p where p."organizationId" = target_org
    and (target_project is null or p.id = target_project) and public.workspace_project_role(actor, p.id) is not null
  ), templates as (
    select ((i."createdAt" at time zone 'UTC') - make_interval(mins => offset_minutes))::date as bucket_date, count(*) n
    from public.interviews i join projects p on p.id = i."projectId"
    where i."createdAt" between period_start and period_end group by 1
  ), durations as (
    select ((s."createdAt" at time zone 'UTC') - make_interval(mins => offset_minutes))::date as bucket_date, sum(s."totalDurationSeconds") seconds
    from public.sessions s join public.interviews i on i.id = s."interviewId" join projects p on p.id = i."projectId"
    where s."createdAt" between period_start and period_end group by 1
  )
  select jsonb_build_object(
    'templates', jsonb_build_object('used',coalesce((select sum(n) from templates),0)),
    'sessionTime', jsonb_build_object('usedSeconds',coalesce((select sum(seconds) from durations),0)),
    'seats', jsonb_build_object('used',(select count(*) from public.organization_members where "workspaceId" = target_org)),
    'daily', (select jsonb_agg(jsonb_build_object('date', d::date, 'aiTokens',0,'sessionMinutes',round(coalesce(durations.seconds,0)/60.0),'templates',coalesce(templates.n,0)) order by d)
      from generate_series(((period_start at time zone 'UTC') - make_interval(mins => offset_minutes))::date::timestamp,
        ((period_end at time zone 'UTC') - make_interval(mins => offset_minutes))::date::timestamp, interval '1 day') d
      left join templates on templates.bucket_date = d::date left join durations on durations.bucket_date = d::date)
  ) where exists(select 1 from public.organization_members where "userId" = actor and "workspaceId" = target_org)
    and (target_project is null or exists(select 1 from projects where id = target_project))
$$;
revoke all on function public.workspace_usage(uuid,uuid,uuid,timestamptz,timestamptz,integer) from public, anon, authenticated;
grant execute on function public.workspace_usage(uuid,uuid,uuid,timestamptz,timestamptz,integer) to service_role;

