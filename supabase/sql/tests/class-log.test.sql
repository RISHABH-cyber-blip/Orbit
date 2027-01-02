-- Checks the rules, then undoes everything. "Success" means all tests passed.
-- Needs at least one signed-up user.
begin;
do $$
declare
  me uuid := (select id from auth.users limit 1);
  stranger uuid := gen_random_uuid();
  ev uuid;
  n int;
begin
  if me is null then raise exception 'Sign up one user in the app first'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', me::text, true);
  perform set_config('role', 'authenticated', true);

  insert into public.timetable_events (user_id, day_of_week, start_time, end_time, subject)
    values (me, 1, '09:00', '10:00', 'TEST class') returning id into ev;

  -- 1. owner can mark done, marking twice does no harm
  insert into public.class_log (log_date, event_id) values (current_date, ev);
  insert into public.class_log (log_date, event_id) values (current_date, ev) on conflict do nothing;
  select count(*) into n from public.class_log where event_id = ev;
  if n <> 1 then raise exception 'FAIL 1: wrong row count'; end if;

  -- 2. another user sees nothing and cannot use my class
  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', stranger::text, true);
  select count(*) into n from public.class_log where event_id = ev;
  if n <> 0 then raise exception 'FAIL 2: stranger can read'; end if;
  delete from public.class_log where event_id = ev;
  begin
    insert into public.class_log (log_date, event_id) values (current_date + 1, ev);
    raise exception 'FAIL 2: stranger can write';
  exception when insufficient_privilege then null;
  end;

  -- 3. the owner still has the row and can undo it
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', me::text, true);
  delete from public.class_log where event_id = ev;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FAIL 3: my row was lost'; end if;

  -- 4. people who are not signed in get nothing
  perform set_config('role', 'anon', true);
  begin
    select count(*) into n from public.class_log;
    raise exception 'FAIL 4: anon can read';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;