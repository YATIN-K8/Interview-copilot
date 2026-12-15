alter table if exists antifirm_practice."Session"
  add column if not exists "allowanceMinutes" integer not null default 5
  check ("allowanceMinutes" in (5,15,30,60));
