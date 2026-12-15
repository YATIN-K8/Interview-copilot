-- Standalone FastAPI database only. Never assign historical rows to the first login.
-- Before rollout, backfill owner_id from verified project ownership records.
begin;
alter table projects add column if not exists owner_id varchar(255);
create index if not exists ix_projects_owner_id on projects(owner_id);
commit;
