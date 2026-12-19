-- State is shared across Vercel instances. Automatic stops start disabled.
create table public.vm_activity (
  service text primary key check (service in ('judge','meet')),
  automatic boolean not null default false,
  touched timestamptz not null default now(),
  stopping_until timestamptz,
  ready_until timestamptz
);
alter table public.vm_activity enable row level security;
revoke all on public.vm_activity from public, anon, authenticated;
insert into public.vm_activity(service) values ('judge'), ('meet');

create function public.vm_action(s text, op text) returns text
language plpgsql security definer set search_path = '' as $$
declare r public.vm_activity; t timestamptz;
begin
  select * into strict r from public.vm_activity where service=s for update;
  t := clock_timestamp();
  if op='stopped' then
    update public.vm_activity set stopping_until=null,ready_until=null where service=s;
    return 'off';
  end if;
  if r.stopping_until > t then return 'stopping'; end if;
  if op='claim' then
    if not r.automatic or r.touched > t - (case when s='judge' then interval '15 min' else interval '20 min' end)
      then return 'keep'; end if;
    update public.vm_activity set stopping_until=t+interval '150 seconds', ready_until=null where service=s;
    return 'stop';
  elsif op='touch' then
    update public.vm_activity set touched=t where service=s;
    if r.ready_until > t then return 'ready'; end if;
    return 'check';
  elsif op='ready' then
    update public.vm_activity set touched=t,ready_until=t+interval '60 seconds' where service=s;
    return 'ready';
  elsif op='busy' then
    update public.vm_activity set touched=t where service=s;
    return 'keep';
  end if;
  raise exception 'Unknown operation';
end $$;
revoke all on function public.vm_action(text,text) from public, anon, authenticated;
grant execute on function public.vm_action(text,text) to service_role;
