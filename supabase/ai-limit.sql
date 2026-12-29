-- Orbit part 3: at most 50 AI plans per user per day. Safe to run more than once.
begin;

create table if not exists public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day date not null,
  used int not null default 1,
  primary key (user_id, day)
);
-- no policy and no grant: users cannot read or reset their own count
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

create or replace function public.use_ai_credit()
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then return false; end if;
  insert into public.ai_usage as u (user_id, day)
    values (auth.uid(), (now() at time zone 'Asia/Kolkata')::date)
    on conflict (user_id, day) do update set used = u.used + 1 where u.used < 50;
  return found;
end;
$$;

revoke execute on function public.use_ai_credit() from public, anon;
grant execute on function public.use_ai_credit() to authenticated;

commit;