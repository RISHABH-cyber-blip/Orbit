-- Checks the rules, then undoes everything. "Success" means all tests passed.
-- Needs at least one signed-up user.
begin;
do $$
declare
  me uuid := (select id from auth.users limit 1);
  stranger uuid := gen_random_uuid();
  ev uuid;
  tk uuid;
  n int;
begin
  if me is null then raise exception 'Sign up one user in the app first'; end if;

  -- act as a signed-in user
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', me::text, true);
  perform set_config('role', 'authenticated', true);

  insert into public.timetable_events (user_id, day_of_week, start_time, end_time, subject)
    values (me, 1, '22:00', '23:00', 'TEST subject') returning id into ev;
  insert into public.tasks (user_id, title, duration_minutes)
    values (me, 'TEST task', 15) returning id into tk;

  -- 1. owner can save a change
  insert into public.day_changes (change_date, event_id, task_id, new_end)
    values (current_date, ev, tk, '22:45');

  -- 2. the same change cannot be saved twice
  begin
    insert into public.day_changes (change_date, event_id, task_id, new_end)
      values (current_date, ev, tk, '22:30');
    raise exception 'FAIL 2: duplicate saved';
  exception when unique_violation then null;
  end;

  -- 3. a task length of 0 is refused
  begin
    update public.tasks set duration_minutes = 0 where id = tk;
    raise exception 'FAIL 3: bad length saved';
  exception when check_violation then null;
  end;

  -- 4. another user sees nothing and cannot use my rows
  perform set_config('request.jwt.claims', json_build_object('sub', stranger, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', stranger::text, true);
  select count(*) into n from public.day_changes where task_id = tk;
  if n <> 0 then raise exception 'FAIL 4: stranger can read'; end if;
  delete from public.day_changes where task_id = tk;
  begin
    insert into public.day_changes (change_date, event_id, task_id)
      values (current_date + 1, ev, tk);
    raise exception 'FAIL 4: stranger can write';
  exception when insufficient_privilege then null;
  end;

  -- 5. back to the owner: the row survived, and Reject removes it
  perform set_config('request.jwt.claims', json_build_object('sub', me, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', me::text, true);
  select count(*) into n from public.day_changes where task_id = tk;
  if n <> 1 then raise exception 'FAIL 5: stranger deleted my row'; end if;
  update public.tasks set status = 'rejected' where id = tk;
  select count(*) into n from public.day_changes where task_id = tk;
  if n <> 0 then raise exception 'FAIL 5: reject kept the change'; end if;

  -- 6. people who are not signed in get nothing
  perform set_config('role', 'anon', true);
  begin
    select count(*) into n from public.day_changes;
    raise exception 'FAIL 6: anon can read';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;