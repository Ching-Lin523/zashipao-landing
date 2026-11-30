\set ON_ERROR_STOP on

do $$
begin
  if not exists (
    select 1 from public.recurring_goals
    where id = '30000000-0000-0000-0000-000000000001'
      and cadence_unit = 'week' and interval_count = 1 and target_count = 2
      and starts_on = date '2026-11-02' and time_zone = 'Asia/Taipei'
  ) then raise exception 'legacy weekly goal was not mapped correctly'; end if;

  if not exists (
    select 1 from public.tasks
    where user_id = '20000000-0000-0000-0000-000000000001' and id = 900001
      and recurring_goal_id = '30000000-0000-0000-0000-000000000001'
      and period_start = date '2026-11-02' and period_end = date '2026-11-08'
      and occurrence_number = 1 and completed
  ) then raise exception 'legacy occurrence was not mapped correctly'; end if;

  if (select completed_at from public.tasks
      where user_id = '20000000-0000-0000-0000-000000000001' and id = 900001) is not null
  then raise exception 'migration invented a completion timestamp for legacy data'; end if;
end;
$$;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-0000-0000-000000000001', true);

insert into public.weekly_goals(user_id, title, weekly_count)
values (auth.uid(), '相容模式每週閱讀', 1);

do $$
begin
  if not exists (
    select 1 from public.recurring_goals
    where user_id = auth.uid() and title = '相容模式每週閱讀'
      and cadence_unit = 'week' and interval_count = 1 and target_count = 1
  ) then raise exception 'legacy weekly insert was not mirrored'; end if;
end;
$$;

rollback;
