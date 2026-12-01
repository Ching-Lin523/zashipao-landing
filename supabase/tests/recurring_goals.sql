begin;

insert into auth.users(
  instance_id, id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000001', 'authenticated', 'authenticated',
   'recurring-a@example.test', '', '{}'::jsonb, '{}'::jsonb, now(), now()),
  ('00000000-0000-0000-0000-000000000000', '10000000-0000-0000-0000-000000000002', 'authenticated', 'authenticated',
   'recurring-b@example.test', '', '{}'::jsonb, '{}'::jsonb, now(), now());

do $$
declare v_start date; v_end date;
begin
  select period_start, period_end into v_start, v_end
    from public.recurring_period_for('day', 2, date '2026-11-23', date '2026-11-24');
  if (v_start, v_end) is distinct from (date '2026-11-23', date '2026-11-24') then
    raise exception 'two-day period mismatch: % - %', v_start, v_end;
  end if;

  select period_start, period_end into v_start, v_end
    from public.recurring_period_for('week', 2, date '2026-11-23', date '2026-12-01');
  if (v_start, v_end) is distinct from (date '2026-11-23', date '2026-12-06') then
    raise exception 'two-week period mismatch: % - %', v_start, v_end;
  end if;

  select period_start, period_end into v_start, v_end
    from public.recurring_period_for('week', 1, date '2026-11-29', date '2026-11-29');
  if (v_start, v_end) is distinct from (date '2026-11-29', date '2026-12-05') then
    raise exception 'custom weekly start mismatch: % - %', v_start, v_end;
  end if;

  select period_start, period_end into v_start, v_end
    from public.recurring_period_for('month', 2, date '2026-01-31', date '2026-02-15');
  if (v_start, v_end) is distinct from (date '2026-01-31', date '2026-03-30') then
    raise exception 'two-month period mismatch: % - %', v_start, v_end;
  end if;

  select period_start, period_end into v_start, v_end
    from public.recurring_period_for('month', 1, date '2028-01-31', date '2028-02-29');
  if (v_start, v_end) is distinct from (date '2028-02-29', date '2028-03-30') then
    raise exception 'leap-month period mismatch: % - %', v_start, v_end;
  end if;

  select period_start, period_end into v_start, v_end
    from public.recurring_period_for('month', 1, date '2026-11-29', date '2026-11-29');
  if (v_start, v_end) is distinct from (date '2026-11-29', date '2026-12-28') then
    raise exception 'custom monthly start mismatch: % - %', v_start, v_end;
  end if;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000001', true);

select public.create_recurring_goal(
  '運動', 'week', 1, 3,
  date_trunc('week', clock_timestamp() at time zone 'UTC')::date,
  null, 'UTC'
);

select public.create_recurring_goal(
  '讀書一小時', 'week', 2, 1,
  date_trunc('week', clock_timestamp() at time zone 'UTC')::date,
  null, 'UTC'
);

select public.create_recurring_goal(
  '整理帳目', 'month', 1, 2,
  date_trunc('month', clock_timestamp() at time zone 'UTC')::date,
  null, 'UTC'
);

do $$
declare v_count integer;
begin
  select count(*) into v_count from public.tasks
    where user_id = auth.uid() and recurring_goal_id is not null;
  if v_count <> 6 then raise exception 'expected 6 occurrences, got %', v_count; end if;

  if public.ensure_recurring_tasks((clock_timestamp() at time zone 'UTC')::date) <> 0 then
    raise exception 'idempotent ensure inserted duplicate occurrences';
  end if;

  select count(*) into v_count from public.tasks
    where user_id = auth.uid() and recurring_goal_id = (
      select id from public.recurring_goals where user_id = auth.uid() and title = '運動'
    );
  if v_count <> 3 then raise exception 'weekly target mismatch: %', v_count; end if;
end;
$$;

do $$
declare v_task_id bigint;
begin
  select id into v_task_id from public.tasks
    where user_id = auth.uid() and recurring_goal_id = (
      select id from public.recurring_goals where user_id = auth.uid() and title = '運動'
    ) order by occurrence_number limit 1;
  perform public.set_task_completion(v_task_id, true);
  if not exists (
    select 1 from public.tasks where user_id = auth.uid()
      and id = v_task_id
      and completed and completed_at is not null
  ) then raise exception 'completion timestamp was not recorded'; end if;
  perform public.set_task_completion(v_task_id, false);
  if not exists (
    select 1 from public.tasks where user_id = auth.uid()
      and id = v_task_id
      and not completed and completed_at is null
  ) then raise exception 'completion undo did not clear timestamp'; end if;
end;
$$;

do $$
declare
  v_goal_id uuid;
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
  v_skipped_date date;
  v_effective date;
  v_count integer;
begin
  select id into v_goal_id from public.recurring_goals
    where user_id = auth.uid() and title = '運動';

  -- Materializing a far-future period must not delay an edited rule past all
  -- the unmaterialized periods between today and that date.
  perform public.ensure_recurring_tasks(v_today + 28);
  v_effective := public.update_recurring_goal_v2(
    v_goal_id, '運動', 'week', 1, 2, v_today, null, 'UTC'
  );
  if v_effective <> v_today then
    raise exception 'edited rule should take effect today, got %', v_effective;
  end if;

  v_skipped_date := v_today + 14;
  perform public.ensure_recurring_tasks(v_skipped_date);
  select count(*) into v_count from public.tasks
    where user_id = auth.uid() and recurring_goal_id = v_goal_id
      and v_skipped_date between period_start and period_end;
  if v_count <> 2 then
    raise exception 'edited rule failed to fill skipped period: % occurrences', v_count;
  end if;
end;
$$;

select public.stop_recurring_goal((
  select id from public.recurring_goals where user_id = auth.uid() and title = '讀書一小時'
));
do $$
begin
  if not exists (
    select 1 from public.recurring_goals where user_id = auth.uid() and title = '讀書一小時'
      and not active and stopped_at is not null
  ) then raise exception 'goal was not stopped'; end if;
  if not exists (
    select 1 from public.tasks where user_id = auth.uid() and recurring_goal_id = (
      select id from public.recurring_goals where user_id = auth.uid() and title = '讀書一小時'
    )
  ) then raise exception 'stopping a goal removed occurrence history'; end if;
end;
$$;

select public.delete_recurring_goal((
  select id from public.recurring_goals where user_id = auth.uid() and title = '讀書一小時'
));
do $$
begin
  if exists (
    select 1 from public.recurring_goals where user_id = auth.uid() and title = '讀書一小時'
  ) then raise exception 'deleting a goal left the recurring rule behind'; end if;
  if exists (
    select 1 from public.tasks where user_id = auth.uid() and title = '讀書一小時'
      and recurring_goal_id is not null
  ) then raise exception 'deleting a goal left generated tasks behind'; end if;
end;
$$;

select set_config('request.jwt.claim.sub', '10000000-0000-0000-0000-000000000002', true);
do $$
declare v_count integer;
begin
  select count(*) into v_count from public.recurring_goals;
  if v_count <> 0 then raise exception 'RLS exposed another user recurring goals'; end if;
  select count(*) into v_count from public.tasks where recurring_goal_id is not null;
  if v_count <> 0 then raise exception 'RLS exposed another user occurrences'; end if;
end;
$$;

rollback;
