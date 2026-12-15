from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase
from fastapi import Request
from sqlalchemy import event, select
from sqlalchemy.orm import with_loader_criteria
from app.config import get_settings

settings = get_settings()

engine = create_async_engine(
    settings.database_url,
    echo=settings.app_env == "development",
    pool_size=5,
    max_overflow=10,
)

AsyncSessionLocal = async_sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass




def scope_reads(state):
    """Apply the authenticated project boundary to ORM selects, including get()."""
    if not state.is_select:
        return
    from app.models.project import Project, Role, Candidate, Interview, InterviewEvent
    owner = state.session.info["owner_id"]
    projects = select(Project.__table__.c.id).where(Project.__table__.c.owner_id == owner)
    roles = select(Role.__table__.c.id).where(Role.__table__.c.project_id.in_(projects))
    candidates = select(Candidate.__table__.c.id).where(Candidate.__table__.c.role_id.in_(roles))
    interviews = select(Interview.__table__.c.id).where(Interview.__table__.c.candidate_id.in_(candidates))
    state.statement = state.statement.options(
        with_loader_criteria(Project, Project.owner_id == owner, include_aliases=True),
        with_loader_criteria(Role, Role.project_id.in_(projects), include_aliases=True),
        with_loader_criteria(Candidate, Candidate.role_id.in_(roles), include_aliases=True),
        with_loader_criteria(Interview, Interview.candidate_id.in_(candidates), include_aliases=True),
        with_loader_criteria(InterviewEvent, InterviewEvent.interview_id.in_(interviews), include_aliases=True),
    )


async def get_db(request: Request):
    async with AsyncSessionLocal() as session:
        session.info["owner_id"] = request.state.user_claims["uid"]
        event.listen(session.sync_session, "do_orm_execute", scope_reads)
        try:
            yield session
        finally:
            await session.close()


async def init_db():
    """Create all tables on startup (dev only; use Alembic for prod)."""
    from app.models import project  # noqa: F401 - register the ORM tables
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
