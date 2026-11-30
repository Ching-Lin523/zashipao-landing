begin;

create or replace function public.recurring_period_for(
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
    v_bucket := ((p_date - p_starts_on) / (7 * p_interval_count));
    period_start := p_starts_on + (v_bucket * 7 * p_interval_count);
    period_end := period_start + (7 * p_interval_count) - 1;
  elsif p_cadence_unit = 'month' then
    v_months := (extract(year from p_date)::integer - extract(year from p_starts_on)::integer) * 12
      + extract(month from p_date)::integer - extract(month from p_starts_on)::integer;
    v_bucket := v_months / p_interval_count;
    v_anchor := (p_starts_on + make_interval(months => v_bucket * p_interval_count))::date;
    if v_anchor > p_date then
      v_bucket := v_bucket - 1;
      v_anchor := (p_starts_on + make_interval(months => v_bucket * p_interval_count))::date;
    end if;
    period_start := v_anchor;
    period_end := (
      p_starts_on + make_interval(months => (v_bucket + 1) * p_interval_count) - interval '1 day'
    )::date;
  else
    raise exception 'INVALID_CADENCE';
  end if;
  return next;
end;
$$;

create function public.reanchor_recurring_periods_20261129() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_updated integer;
begin
  with corrected as (
    select
      t.id,
      period.period_start,
      least(period.period_end, coalesce(g.ends_on, period.period_end)) as period_end
    from public.tasks t
    join public.recurring_goals g on g.id = t.recurring_goal_id and g.user_id = t.user_id
    cross join lateral public.recurring_period_for(
      g.cadence_unit,
      g.interval_count,
      g.starts_on,
      greatest(t.period_end, g.starts_on)
    ) period
  )
  update public.tasks t
  set period_start = corrected.period_start,
      period_end = corrected.period_end
  from corrected
  where t.id = corrected.id
    and (t.period_start, t.period_end) is distinct from (corrected.period_start, corrected.period_end);
  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

revoke all on function public.reanchor_recurring_periods_20261129() from public, anon, authenticated;
select public.reanchor_recurring_periods_20261129();
drop function public.reanchor_recurring_periods_20261129();

commit;
