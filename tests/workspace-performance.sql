-- Exercise the production schema without leaving interview or workspace fixtures.
begin;
do $test$
declare
  actor uuid;
  viewer_id uuid;
  org uuid := gen_random_uuid();
  proj uuid := gen_random_uuid();
  retry_id uuid := gen_random_uuid();
  template jsonb := '{"title":"Transaction check","chatEnabled":true,"voiceEnabled":true,"videoEnabled":false,"language":"en","aiTone":"FRIENDLY","aiName":"Tiya","followUpDepth":"MODERATE","antiCheatingEnabled":false}';
  items jsonb := '[{"text":"First question","type":"OPEN_ENDED","isRequired":true},{"text":"Second question","type":"OPEN_ENDED","isRequired":false}]';
  saved jsonb;
begin
  select id into strict actor from auth.users order by id limit 1;
  select id into strict viewer_id from auth.users where id <> actor order by id limit 1;
  insert into public.organizations(id,name,slug,"ownerId") values(org,'Transaction check',org::text,actor);
  insert into public.organization_members("workspaceId","userId",role) values(org,actor,'OWNER'),(org,viewer_id,'VIEWER');
  insert into public.projects(id,"organizationId",name,"createdBy") values(proj,org,'Transaction check',actor);
  if public.workspace_project_role(viewer_id,proj) is distinct from 'VIEWER' then raise exception 'Viewer role mismatch'; end if;
  begin
    perform public.save_generated_interview_once(viewer_id,proj,retry_id,template,items);
    raise exception 'Viewer save should be denied';
  exception when insufficient_privilege then null;
  end;
  insert into public.project_members("projectId","userId",role) values(proj,actor,'MEMBER');
  if (public.workspace_projects(viewer_id,org) @> jsonb_build_array(jsonb_build_object('id',proj))) then raise exception 'Workspace scope mismatch'; end if;
  if public.workspace_usage(viewer_id,org,proj,now()-interval '1 day',now(),0) is not null then raise exception 'Usage scope mismatch'; end if;
  if public.workspace_project_role(actor,proj) is distinct from 'OWNER' then raise exception 'Effective role mismatch'; end if;
  begin
    perform public.save_generated_interview_once(actor,proj,retry_id,template,items || '[{"text":"bad question","type":"invalid"}]'::jsonb);
    raise exception 'Malformed question accepted';
  exception when invalid_text_representation then null;
  end;
  if exists(select 1 from public.interviews where "projectId"=proj) then raise exception 'Partial save'; end if;
  saved := public.save_generated_interview_once(actor,proj,retry_id,template,items);
  if saved->'questions'->1->>'text' <> 'Second question' or saved->>'requireInvite' <> 'true' then raise exception 'Template mismatch'; end if;
  if public.save_generated_interview_once(actor,proj,retry_id,template,items)->>'id' is distinct from saved->>'id' then raise exception 'Duplicate save'; end if;
  if public.workspace_bootstrap(actor,org)->>'organizationId' is distinct from org::text then raise exception 'Workspace selection mismatch'; end if;
  if (public.workspace_usage(actor,org,proj,now()-interval '1 day',now(),0)#>>'{templates,used}')::int is distinct from 1 then raise exception 'Usage count mismatch'; end if;
end $test$;
rollback;
