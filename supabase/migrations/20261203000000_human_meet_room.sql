alter table public.interviewer_interviews
  add column if not exists meet_room_slug text,
  add column if not exists meet_host_user_id uuid;
