-- Orbit part 2: today's changes. Safe to run more than once.
-- Run after schema.sql and supabase-migration.sql.
begin;

-- 1. What a task needs to remember
alter table public.tasks add column if not exists duration_minutes int
  check (duration_minutes between 1 and 1440);
alter table public.tasks add column if not exists parts jsonb
  check (jsonb_typeof(parts) = 'array' and jsonb_array_length(parts) <= 20);
alter table public.tasks add column if not exists skip_count int not null default 0
  check (skip_count >= 0);

-- 2. Changes to one date only. The weekly timetable is never edited.
create table if not exists public.day_changes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  change_date date not null,
  event_id uuid not null references public.timetable_events on delete cascade,
  task_id uuid not null references public.tasks on delete cascade,
  new_end time, -- empty = subject postponed on this date
  created_at timestamptz not null default now(),
  unique (change_date, event_id, task_id)
);
create index if not exists day_changes_user_date_idx on public.day_changes (user_id, change_date);
create index if not exists day_changes_task_idx on public.day_changes (task_id);

-- 3. Only signed-in users, only their own rows, only their own subject and task
alter table public.day_changes enable row level security;
revoke all on public.day_changes from anon;
grant select, insert, update, delete on public.day_changes to authenticated;

drop policy if exists "Users manage their own day changes" on public.day_changes;
create policy "Users manage their own day changes" on public.day_changes
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (select 1 from public.timetable_events e
                where e.id = day_changes.event_id and e.user_id = auth.uid())
    and exists (select 1 from public.tasks t
                where t.id = day_changes.task_id and t.user_id = auth.uid())
  );

-- 4. Reject, Later, Skip or a new date gives the subject its time back
create or replace function public.clear_day_changes()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status in ('rejected', 'later', 'skipped') or new.task_date <> old.task_date then
    delete from public.day_changes where task_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_clear_day_changes on public.tasks;
create trigger tasks_clear_day_changes
  after update of status, task_date on public.tasks
  for each row execute function public.clear_day_changes();

commit;