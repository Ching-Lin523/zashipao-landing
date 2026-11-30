create function public.update_recurring_goal_v2(
  p_goal_id uuid,
  p_title text,
  p_cadence_unit text,
  p_interval_count integer,
  p_target_count integer,
  p_starts_on date,
  p_ends_on date,
  p_time_zone text
) returns date
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_goal public.recurring_goals%rowtype;
  v_today date;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_goal from public.recurring_goals
    where id = p_goal_id and user_id = v_user and stopped_at is null for update;
  if not found then raise exception 'GOAL_NOT_FOUND'; end if;

  v_today := (clock_timestamp() at time zone p_time_zone)::date;
  if p_starts_on is null or p_starts_on < v_today then raise exception 'INVALID_START_DATE'; end if;
  if p_ends_on is not null and p_ends_on < p_starts_on then raise exception 'INVALID_END_DATE'; end if;

  update public.recurring_goals set
    title = p_title,
    cadence_unit = p_cadence_unit,
    interval_count = p_interval_count,
    target_count = p_target_count,
    starts_on = p_starts_on,
    ends_on = p_ends_on,
    time_zone = p_time_zone
  where id = p_goal_id and user_id = v_user;
  return p_starts_on;
end;
$$;

revoke all on function public.update_recurring_goal_v2(uuid, text, text, integer, integer, date, date, text) from public, anon;
grant execute on function public.update_recurring_goal_v2(uuid, text, text, integer, integer, date, date, text) to authenticated;
