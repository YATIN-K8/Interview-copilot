-- Only run against an isolated, seeded local database. All changes roll back.
begin;
do $$
declare sid uuid; iid uuid; cid uuid; result jsonb; prior int; n int;
begin
 select id into strict sid from public.sessions limit 1;
 delete from public.messages where "sessionId"=sid;
 update public.sessions set status='IN_PROGRESS', interview_deadline=now()-interval '1 minute' where id=sid;
 insert into public.messages ("sessionId",role,"contentType",content) values(sid,'USER','TEXT',E' \t\n');
 perform public.expire_interviews();
 assert (select status='ABANDONED' from public.sessions where id=sid);
 update public.sessions set status='IN_PROGRESS' where id=sid;
 insert into public.messages ("sessionId",role,"contentType",content) values(sid,'USER','TEXT','Answered');
 perform public.expire_interviews();
 assert (select status='COMPLETED' and "completedAt"=interview_deadline from public.sessions where id=sid);
 update public.sessions set status='IN_PROGRESS' where id=sid;
 insert into public.messages ("sessionId",role,"contentType",content) values(sid,'USER','TEXT','Regression test');
 result:=public.finish_interview_once(sid,now(),42,null,now());
 assert result='{"won":true,"status":"COMPLETED"}'::jsonb;
 assert public.finish_interview_once(sid,now(),42)='{"won":false,"status":"COMPLETED"}'::jsonb;
 begin
 insert into public.messages ("sessionId",role,"contentType",content) values(sid,'USER','TEXT','Late test');
 raise exception 'Late insert accepted';
 exception when check_violation then null;
 end;
 select id,candidate_id,jsonb_array_length(interviewer_flags) into strict iid,cid,prior from public.interviewer_interviews limit 1;
 select jsonb_array_length(verification_flags) into n from public.interviewer_candidates where id=cid;
 perform public.publish_interview_event(iid,'interviewer_flag','{"reason":"test"}');
 perform public.publish_interview_event(iid,'transcript_segment','{"speaker":"candidate","text":"Demo"}');
 assert (select jsonb_array_length(interviewer_flags)=prior+1 and right(transcript,16)='Candidate: Demo'||chr(10) from public.interviewer_interviews where id=iid);
 assert (select jsonb_array_length(verification_flags)=n+1 from public.interviewer_candidates where id=cid);
 assert not has_function_privilege('authenticated','public.finish_interview_once(uuid,timestamptz,integer,timestamptz,timestamptz)','execute');
end $$;
rollback;
