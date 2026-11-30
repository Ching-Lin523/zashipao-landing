create or replace function public.ensure_recurring_tasks(p_date date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_goal public.recurring_goals%rowtype;
  v_period record;
  v_today date;
  v_inserted integer;
  v_total integer := 0;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_date is null then raise exception 'INVALID_DATE'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text, 20261129));

  for v_goal in
    select * from public.recurring_goals
    where user_id = v_user and active and stopped_at is null
      and p_date >= starts_on and (ends_on is null or p_date <= ends_on)
    order by created_at, id
  loop
    v_today := (clock_timestamp() at time zone v_goal.time_zone)::date;
    select * into v_period from public.recurring_period_for(
      v_goal.cadence_unit, v_goal.interval_count, v_goal.starts_on, p_date
    );
    if not found then continue; end if;
    if v_period.period_end < v_today or v_period.period_start > v_today + 365 then continue; end if;

    -- Existing periods retain the rule that created them, even when a later edit
    -- produces a differently aligned period that would otherwise overlap them.
    if exists (
      select 1 from public.tasks t
      where t.user_id = v_user and t.recurring_goal_id = v_goal.id
        and t.period_start <= v_period.period_end
        and t.period_end >= v_period.period_start
    ) then
      continue;
    end if;

    insert into public.tasks(
      user_id, id, title, deadline, first_noticed,
      recurring_goal_id, period_start, period_end, occurrence_number
    )
    select
      v_user, nextval('public.weekly_task_ids'), v_goal.title,
      least(v_period.period_end, coalesce(v_goal.ends_on, v_period.period_end)),
      v_today, v_goal.id, v_period.period_start, v_period.period_end, occurrence
    from generate_series(1, v_goal.target_count) occurrence
    on conflict (user_id, recurring_goal_id, period_start, occurrence_number) do nothing;
    get diagnostics v_inserted = row_count;
    v_total := v_total + v_inserted;
  end loop;
  return v_total;
end;
$$;

create or replace function public.update_recurring_goal(
  p_goal_id uuid,
  p_title text,
  p_cadence_unit text,
  p_interval_count integer,
  p_target_count integer,
  p_ends_on date,
  p_time_zone text
) returns date
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_goal public.recurring_goals%rowtype;
  v_effective date;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_goal from public.recurring_goals
    where id = p_goal_id and user_id = v_user and stopped_at is null for update;
  if not found then raise exception 'GOAL_NOT_FOUND'; end if;

  v_effective := greatest(
    (clock_timestamp() at time zone p_time_zone)::date,
    v_goal.starts_on
  );
  if p_ends_on is not null and p_ends_on < v_effective then raise exception 'INVALID_END_DATE'; end if;

  update public.recurring_goals set
    title = p_title,
    cadence_unit = p_cadence_unit,
    interval_count = p_interval_count,
    target_count = p_target_count,
    starts_on = v_effective,
    ends_on = p_ends_on,
    time_zone = p_time_zone
  where id = p_goal_id and user_id = v_user;
  return v_effective;
end;
$$;

revoke all on function public.ensure_recurring_tasks(date) from public, anon;
revoke all on function public.update_recurring_goal(uuid, text, text, integer, integer, date, text) from public, anon;
grant execute on function public.ensure_recurring_tasks(date) to authenticated;
grant execute on function public.update_recurring_goal(uuid, text, text, integer, integer, date, text) to authenticated;
