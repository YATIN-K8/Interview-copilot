-- Give older standalone rooms a listing in the recruiter's personal default project.
DO $$
DECLARE old_room record; source_id uuid;
BEGIN
  FOR old_room IN
    SELECT h.id, h.created_at, r.title, r.jd_raw, h.meet_host_user_id AS owner_id,
           (SELECT p.id FROM projects p JOIN organizations o ON o.id=p."organizationId"
             WHERE o."ownerId"=h.meet_host_user_id AND o.name='Personal' AND p.name='Default'
             ORDER BY p."createdAt",p.id LIMIT 1) AS project_id
      FROM interviewer_interviews h JOIN interviewer_candidates c ON c.id=h.candidate_id
      JOIN interviewer_roles r ON r.id=c.role_id WHERE h.source_interview_id IS NULL
      AND h.meet_host_user_id IS NOT NULL FOR UPDATE OF h
  LOOP
    IF old_room.project_id IS NULL THEN CONTINUE; END IF;
    INSERT INTO interviews(title,description,"userId","projectId","interviewType","createdAt","requireInvite")
    VALUES(old_room.title,old_room.jd_raw,old_room.owner_id,old_room.project_id,'HUMAN INTERVIEW',old_room.created_at,true)
    RETURNING id INTO source_id;
    UPDATE interviewer_interviews SET source_interview_id=source_id WHERE id=old_room.id;
  END LOOP;
END $$;
