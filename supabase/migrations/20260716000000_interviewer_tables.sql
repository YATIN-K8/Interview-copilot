-- ============================================================
-- Interview Copilot — Interviewer Tables — Supabase Migration
-- Run once via: supabase db push  OR  paste into SQL Editor
-- ============================================================

-- Projects
create table if not exists interviewer_projects (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid,                          -- tied to Aural.ai user id (nullable for quick-launch)
  name        text        not null,
  company     text        not null default '',
  headcount   int         not null default 1,
  created_at  timestamptz not null default now()
);

-- Roles
create table if not exists interviewer_roles (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references interviewer_projects(id) on delete cascade,
  title          text not null,
  jd_raw         text not null default '',
  role_category  text not null default 'technical',
  rubric         jsonb,
  weights        jsonb not null default '{"Skill Relevance":30,"Project Relevance":30,"Experience Relevance":40}',
  created_at     timestamptz not null default now()
);

-- Candidates
create table if not exists interviewer_candidates (
  id                   uuid primary key default gen_random_uuid(),
  role_id              uuid not null references interviewer_roles(id) on delete cascade,
  name                 text not null,
  email                text,
  source               text default 'manual',
  fit_score            float,
  fit_score_breakdown  jsonb,
  parsed_resume        jsonb,
  claim_graph          jsonb,
  verification_flags   jsonb not null default '[]',
  resume_uploaded      boolean not null default false,
  resume_storage_path  text,
  created_at           timestamptz not null default now()
);

-- Interviews
create table if not exists interviewer_interviews (
  id                uuid primary key default gen_random_uuid(),
  candidate_id      uuid not null references interviewer_candidates(id) on delete cascade,
  status            text not null default 'scheduled',
  transcript        text not null default '',
  interviewer_flags jsonb not null default '[]',
  segment_scores    jsonb,
  recording_path    text,
  scheduled_at      timestamptz,
  completed_at      timestamptz,
  created_at        timestamptz not null default now()
);

-- Interview Events (timeline log)
create table if not exists interviewer_events (
  id           uuid primary key default gen_random_uuid(),
  interview_id uuid not null references interviewer_interviews(id) on delete cascade,
  event_type   text not null,
  payload      jsonb not null default '{}',
  created_at   timestamptz not null default now()
);

-- Indexes for common queries
create index if not exists idx_roles_project_id        on interviewer_roles(project_id);
create index if not exists idx_candidates_role_id      on interviewer_candidates(role_id);
create index if not exists idx_candidates_fit_score    on interviewer_candidates(fit_score desc nulls last);
create index if not exists idx_interviews_candidate_id on interviewer_interviews(candidate_id);
create index if not exists idx_events_interview_id     on interviewer_events(interview_id);
create index if not exists idx_events_created_at       on interviewer_events(interview_id, created_at asc);

GRANT ALL ON TABLE interviewer_projects TO service_role;
GRANT ALL ON TABLE interviewer_roles TO service_role;
GRANT ALL ON TABLE interviewer_candidates TO service_role;
GRANT ALL ON TABLE interviewer_interviews TO service_role;
GRANT ALL ON TABLE interviewer_events TO service_role;
