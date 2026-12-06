create table if not exists public.voice_relay_leases (
  scope uuid not null, session_id uuid not null references public.sessions(id) on delete cascade,
  lease_id uuid not null, expires_at timestamptz not null, primary key (scope, session_id)
);
alter table public.voice_relay_leases enable row level security;
revoke all on public.voice_relay_leases from public, anon, authenticated;
grant select, insert, update, delete on public.voice_relay_leases to service_role;

create or replace function public.claim_voice_relay_lease(
  p_scope uuid, p_session uuid, p_lease uuid, p_limit int, p_renew boolean
) returns boolean language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_scope::text, 1));
  delete from voice_relay_leases where scope = p_scope and expires_at <= now();
  if p_renew then
    update voice_relay_leases set expires_at = now() + interval '60 seconds'
      where scope = p_scope and session_id = p_session and lease_id = p_lease;
    return found;
  end if;
  if not exists (select 1 from sessions where id = p_session and status = 'IN_PROGRESS') then
    return false;
  end if;
  if (select count(*) from voice_relay_leases where scope = p_scope and session_id <> p_session) >= p_limit then
    return false;
  end if;
  insert into voice_relay_leases values (p_scope, p_session, p_lease, now() + interval '60 seconds')
    on conflict(scope, session_id) do update set lease_id = excluded.lease_id, expires_at = excluded.expires_at;
  return true;
end;
$$;
revoke all on function public.claim_voice_relay_lease(uuid, uuid, uuid, int, boolean) from public, anon, authenticated;
grant execute on function public.claim_voice_relay_lease(uuid, uuid, uuid, int, boolean) to service_role;
