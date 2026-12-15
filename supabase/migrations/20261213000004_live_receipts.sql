create table public.live_ai_receipts (
  nonce uuid primary key, seen_at timestamptz not null default now()
);
alter table public.live_ai_receipts enable row level security;
revoke all on public.live_ai_receipts from public, anon, authenticated;
grant insert,delete on public.live_ai_receipts to service_role;
create index live_ai_receipts_seen_at on public.live_ai_receipts(seen_at);
create function public.trim_live_ai_receipts() returns trigger language plpgsql set search_path='' as $$
begin
 delete from public.live_ai_receipts where seen_at < now()-interval '5 minutes';
 return null;
end $$;
revoke all on function public.trim_live_ai_receipts() from public, anon, authenticated;
grant select(seen_at) on public.live_ai_receipts to service_role;
create trigger trim_live_ai_receipts after insert on public.live_ai_receipts for each statement execute function public.trim_live_ai_receipts();
notify pgrst, 'reload schema';
