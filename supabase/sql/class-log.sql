-- Which classes you marked as done, per date. Safe to run more than once.
-- A row means done. No row after the class ended means missed.
begin;

create table if not exists public.class_log (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  log_date date not null,
  event_id uuid not null references public.timetable_events on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, log_date, event_id)
);

-- only signed-in users, only their own rows, only their own classes
alter table public.class_log enable row level security;
revoke all on public.class_log from anon, authenticated;
grant select, insert, delete on public.class_log to authenticated;

drop policy if exists "Users manage their own class log" on public.class_log;
create policy "Users manage their own class log" on public.class_log
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.timetable_events e
                where e.id = class_log.event_id and e.user_id = auth.uid())
  );

commit;