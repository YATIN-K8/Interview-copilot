create table public.live_ai_bindings (
  kind text not null check (kind in ('voice','meet')),
  run_id uuid not null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  fingerprint text,
  primary key(kind,run_id)
);
alter table public.live_ai_bindings enable row level security;
revoke all on public.live_ai_bindings from public, anon, authenticated;
grant select,insert on public.live_ai_bindings to service_role;
notify pgrst, 'reload schema';
