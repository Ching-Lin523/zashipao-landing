begin;

create table public.recurring_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null,
  cadence_unit text not null,
  interval_count integer not null default 1,
  target_count integer not null default 1,
  starts_on date not null,
  ends_on date,
  time_zone text not null,
  active boolean not null default true,
  paused_at timestamptz,
  stopped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_goals_user_id_id_key unique(user_id, id),
  constraint recurring_goals_title_check check (length(trim(title)) between 1 and 200),
  constraint recurring_goals_cadence_check check (cadence_unit in ('day', 'week', 'month')),
  constraint recurring_goals_interval_check check (interval_count > 0),
  constraint recurring_goals_target_check check (target_count > 0 and target_count <= 100),
  constraint recurring_goals_date_check check (ends_on is null or ends_on >= starts_on),
  constraint recurring_goals_state_check check (stopped_at is null or active = false)
);

create function public.validate_recurring_goal() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.title := btrim(new.title);
  if new.time_zone in ('PST', 'PDT') or not exists (
    select 1 from pg_catalog.pg_timezone_names where name = new.time_zone
  ) then
    raise exception 'INVALID_TIME_ZONE';
  end if;
  if new.stopped_at is not null then new.active := false; end if;
  if tg_op = 'UPDATE' then new.updated_at := clock_timestamp(); end if;
  return new;
end;
$$;

create trigger validate_recurring_goal
before insert or update on public.recurring_goals
for each row execute function public.validate_recurring_goal();

alter table public.recurring_goals enable row level security;
revoke all on public.recurring_goals from anon, authenticated;
grant select, insert, update on public.recurring_goals to authenticated;
create policy "Own recurring goals" on public.recurring_goals for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

insert into public.recurring_goals(
  id, user_id, title, cadence_unit, interval_count, target_count,
  starts_on, time_zone, active, paused_at, created_at, updated_at
)
select
  g.id, g.user_id, g.title, 'week', 1, g.weekly_count,
  coalesce(
    (select min(t.occurrence_week) from public.tasks t
      where t.user_id = g.user_id and t.weekly_goal_id = g.id),
    date_trunc('week', g.created_at at time zone 'Asia/Taipei')::date
  ),
  'Asia/Taipei', g.active,
  case when g.active then null else g.created_at end,
  g.created_at, g.created_at
from public.weekly_goals g
on conflict (id) do nothing;

alter table public.tasks
  add column recurring_goal_id uuid,
  add column period_start date,
  add column period_end date,
  add column completed_at timestamptz;

update public.tasks
set recurring_goal_id = weekly_goal_id,
    period_start = occurrence_week,
    period_end = occurrence_week + 6
where weekly_goal_id is not null;

alter table public.tasks drop constraint task_occurrence_shape;
alter table public.tasks add constraint task_occurrence_shape check (
  (
    recurring_goal_id is null and period_start is null and period_end is null
    and weekly_goal_id is null and occurrence_week is null and occurrence_number is null
  ) or (
    recurring_goal_id is not null and period_start is not null and period_end is not null
    and period_end >= period_start and occurrence_number > 0
    and (
      (weekly_goal_id is null and occurrence_week is null)
      or (weekly_goal_id is not null and occurrence_week = period_start)
    )
  )
);

alter table public.tasks
  add constraint task_recurring_goal_fk foreign key(user_id, recurring_goal_id)
    references public.recurring_goals(user_id, id),
  drop constraint task_weekly_goal_fk,
  add constraint task_weekly_goal_fk foreign key(user_id, weekly_goal_id)
    references public.weekly_goals(user_id, id);

create unique index task_recurring_occurrence
  on public.tasks(user_id, recurring_goal_id, period_start, occurrence_number);

create function public.sync_task_completed_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not new.completed then
    new.completed_at := null;
  elsif tg_op = 'INSERT' then
    new.completed_at := coalesce(new.completed_at, clock_timestamp());
  elsif new.completed is distinct from old.completed then
    new.completed_at := clock_timestamp();
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end;
$$;

create trigger sync_task_completed_at
before insert or update of completed, completed_at on public.tasks
for each row execute function public.sync_task_completed_at();

create function public.recurring_period_for(
  p_cadence_unit text,
  p_interval_count integer,
  p_starts_on date,
  p_date date
) returns table(period_start date, period_end date)
language plpgsql immutable set search_path = '' as $$
declare
  v_anchor date;
  v_bucket integer;
  v_months integer;
begin
  if p_date is null or p_starts_on is null or p_interval_count is null or p_interval_count <= 0 then
    raise exception 'INVALID_PERIOD';
  end if;
  if p_date < p_starts_on then return; end if;

  if p_cadence_unit = 'day' then
    v_bucket := ((p_date - p_starts_on) / p_interval_count);
    period_start := p_starts_on + (v_bucket * p_interval_count);
    period_end := period_start + p_interval_count - 1;
  elsif p_cadence_unit = 'week' then
    v_anchor := p_starts_on - (extract(isodow from p_starts_on)::integer - 1);
    v_bucket := ((p_date - v_anchor) / (7 * p_interval_count));
    period_start := v_anchor + (v_bucket * 7 * p_interval_count);
    period_end := period_start + (7 * p_interval_count) - 1;
  elsif p_cadence_unit = 'month' then
    v_anchor := make_date(extract(year from p_starts_on)::integer, extract(month from p_starts_on)::integer, 1);
    v_months := (extract(year from p_date)::integer - extract(year from v_anchor)::integer) * 12
      + extract(month from p_date)::integer - extract(month from v_anchor)::integer;
    v_bucket := v_months / p_interval_count;
    period_start := (v_anchor + make_interval(months => v_bucket * p_interval_count))::date;
    period_end := (period_start + make_interval(months => p_interval_count) - interval '1 day')::date;
  else
    raise exception 'INVALID_CADENCE';
  end if;
  return next;
end;
$$;

create function public.ensure_recurring_tasks(p_date date) returns integer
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

    -- A materialized period keeps its original rule even after the goal is edited.
    if exists (
      select 1 from public.tasks t
      where t.user_id = v_user and t.recurring_goal_id = v_goal.id
        and p_date between t.period_start and t.period_end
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

create function public.create_recurring_goal(
  p_title text,
  p_cadence_unit text,
  p_interval_count integer,
  p_target_count integer,
  p_starts_on date,
  p_ends_on date default null,
  p_time_zone text default 'UTC'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_today date;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  insert into public.recurring_goals(
    user_id, title, cadence_unit, interval_count, target_count, starts_on, ends_on, time_zone
  ) values (
    v_user, p_title, p_cadence_unit, p_interval_count, p_target_count, p_starts_on, p_ends_on, p_time_zone
  ) returning id, (clock_timestamp() at time zone time_zone)::date into v_id, v_today;
  if p_starts_on <= v_today and (p_ends_on is null or v_today <= p_ends_on) then
    perform public.ensure_recurring_tasks(v_today);
  end if;
  return v_id;
end;
$$;

create function public.update_recurring_goal(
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
  v_today date;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_goal from public.recurring_goals
    where id = p_goal_id and user_id = v_user and stopped_at is null for update;
  if not found then raise exception 'GOAL_NOT_FOUND'; end if;
  v_today := (clock_timestamp() at time zone p_time_zone)::date;
  select greatest(v_today, v_goal.starts_on, coalesce(max(period_end) + 1, v_goal.starts_on))
    into v_effective from public.tasks
    where user_id = v_user and recurring_goal_id = p_goal_id;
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

create function public.stop_recurring_goal(p_goal_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.recurring_goals
    set active = false, paused_at = null, stopped_at = clock_timestamp()
    where id = p_goal_id and user_id = v_user and stopped_at is null;
  if not found then raise exception 'GOAL_NOT_FOUND'; end if;
end;
$$;

create function public.set_task_completion(p_task_id bigint, p_completed boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_completed is null then raise exception 'INVALID_STATE'; end if;
  update public.tasks set completed = p_completed
    where user_id = v_user and id = p_task_id;
  if not found then raise exception 'TASK_NOT_FOUND'; end if;
end;
$$;

create function public.sync_weekly_goal_to_recurring() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.recurring_goals(
    id, user_id, title, cadence_unit, interval_count, target_count,
    starts_on, time_zone, active, paused_at, created_at
  ) values (
    new.id, new.user_id, new.title, 'week', 1, new.weekly_count,
    date_trunc('week', new.created_at at time zone 'Asia/Taipei')::date,
    'Asia/Taipei', new.active, case when new.active then null else clock_timestamp() end, new.created_at
  )
  on conflict (id) do update set
    title = excluded.title,
    target_count = excluded.target_count,
    active = excluded.active,
    paused_at = case when excluded.active then null else coalesce(public.recurring_goals.paused_at, clock_timestamp()) end;
  return new;
end;
$$;

create trigger sync_weekly_goal_to_recurring
after insert or update of title, weekly_count, active on public.weekly_goals
for each row execute function public.sync_weekly_goal_to_recurring();

create or replace function public.ensure_weekly_tasks(p_week date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_current date;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  v_current := date_trunc('week', clock_timestamp() at time zone 'Asia/Taipei')::date;
  if p_week is null or p_week not in (v_current, v_current + 7) then raise exception 'INVALID_WEEK'; end if;
  perform public.ensure_recurring_tasks(p_week);
end;
$$;

revoke all on function public.validate_recurring_goal() from public, anon, authenticated;
revoke all on function public.sync_task_completed_at() from public, anon, authenticated;
revoke all on function public.recurring_period_for(text, integer, date, date) from public, anon, authenticated;
revoke all on function public.sync_weekly_goal_to_recurring() from public, anon, authenticated;
revoke all on function public.ensure_recurring_tasks(date) from public, anon;
revoke all on function public.create_recurring_goal(text, text, integer, integer, date, date, text) from public, anon;
revoke all on function public.update_recurring_goal(uuid, text, text, integer, integer, date, text) from public, anon;
revoke all on function public.stop_recurring_goal(uuid) from public, anon;
revoke all on function public.set_task_completion(bigint, boolean) from public, anon;
revoke all on function public.ensure_weekly_tasks(date) from public, anon;
grant execute on function public.ensure_recurring_tasks(date) to authenticated;
grant execute on function public.create_recurring_goal(text, text, integer, integer, date, date, text) to authenticated;
grant execute on function public.update_recurring_goal(uuid, text, text, integer, integer, date, text) to authenticated;
grant execute on function public.stop_recurring_goal(uuid) to authenticated;
grant execute on function public.set_task_completion(bigint, boolean) to authenticated;
grant execute on function public.ensure_weekly_tasks(date) to authenticated;

commit;
