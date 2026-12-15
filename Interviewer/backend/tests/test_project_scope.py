"""Run with python -m unittest discover -s tests from the backend directory."""
import unittest

from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session

from app.db import Base, scope_reads
from app.models.project import Candidate, Interview, InterviewEvent, InterviewEventType, Project, Role


class ProjectIsolation(unittest.TestCase):
    def test_owner_boundary(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            for owner in ("one", "two"):
                db.add_all([
                    Project(owner_id=owner, id=owner, name="Team", company="Test"),
                    Role(id=owner, project_id=owner, title="Engineer"),
                    Candidate(id=owner, role_id=owner, name="Test"),
                    Interview(id=owner, candidate_id=owner),
                    InterviewEvent(id=owner, interview_id=owner, event_type=InterviewEventType.INTERVIEWER_FLAG),
                ])
            db.commit()
        for owner, other in (("one", "two"), ("two", "one")):
            with Session(engine, info={"owner_id": owner}) as db:
                event.listen(db, "do_orm_execute", scope_reads)
                for model in (Project, Role, Candidate, Interview, InterviewEvent):
                    self.assertIsNone(db.get(model, other))
                    self.assertIsNotNone(db.get(model, owner))
                    self.assertEqual(list(db.scalars(select(model.id))), [owner])
