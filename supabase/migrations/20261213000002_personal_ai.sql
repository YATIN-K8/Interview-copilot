begin;
create table public.personal_ai_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  sealed text not null check (length(sealed) between 50 and 12000)
);
alter table public.personal_ai_connections enable row level security;
revoke all on public.personal_ai_connections from public, anon, authenticated;
grant select,insert,update,delete on public.personal_ai_connections to service_role;
notify pgrst, 'reload schema';
commit;
