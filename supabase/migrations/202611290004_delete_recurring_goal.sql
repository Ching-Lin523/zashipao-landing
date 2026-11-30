begin;

create function public.delete_recurring_goal(p_goal_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;

  perform 1 from public.recurring_goals
    where id = p_goal_id and user_id = v_user
    for update;
  if not found then raise exception 'GOAL_NOT_FOUND'; end if;

  delete from public.tasks
    where user_id = v_user and recurring_goal_id = p_goal_id;
  delete from public.recurring_goals
    where id = p_goal_id and user_id = v_user;
end;
$$;

revoke all on function public.delete_recurring_goal(uuid) from public, anon;
grant execute on function public.delete_recurring_goal(uuid) to authenticated;

commit;
