-- Room-only task editing. No attendance, media, booking or completion changes.
create function public.update_room_tasks(p_session_id uuid, p_task_ids bigint[], p_new_title text default null, p_new_id bigint default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid := auth.uid(); s public.sessions%rowtype; b uuid; ids bigint[]; v_title text := nullif(btrim(p_new_title),''); result jsonb;
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 perform public.assert_account_available(u);
 select * into s from public.sessions where id=p_session_id for update;
 if not found then raise exception 'SESSION_NOT_FOUND'; end if;
 if not s.is_published then raise exception 'SESSION_CLOSED'; end if;
 if clock_timestamp()<s.starts_at then raise exception 'SESSION_NOT_STARTED'; end if;
 if clock_timestamp()>=s.ends_at then raise exception 'SESSION_ENDED'; end if;
 select id into b from public.bookings where user_id=u and session_id=p_session_id for update;
 if not found then raise exception 'BOOKING_REQUIRED'; end if;
 if exists(select 1 from public.session_results where booking_id=b and finished_at is not null) then raise exception 'PARTICIPATION_ENDED'; end if;
 select coalesce(array_agg(distinct x),'{}'::bigint[]) into ids from unnest(p_task_ids) x where x is not null;
 if v_title is not null then
  if length(v_title)>200 or p_new_id is null or p_new_id<=0 then raise exception 'INVALID_TASKS'; end if;
  -- Stable client id makes retry after an uncertain response safe.
  insert into public.tasks(user_id,id,title) values(u,p_new_id,v_title) on conflict(user_id,id) do nothing;
  if not exists(select 1 from public.tasks where user_id=u and id=p_new_id and tasks.title=v_title and not archived and not completed) then raise exception 'INVALID_TASKS'; end if;
  ids := array_append(ids,p_new_id);
 end if;
 perform id from public.tasks where user_id=u and id=any(ids) order by id for update;
 if exists(select 1 from unnest(ids) x where not exists(
  select 1 from public.tasks t where t.user_id=u and t.id=x and
  ((not t.archived and not t.completed) or exists(select 1 from public.booking_tasks bt where bt.booking_id=b and bt.user_id=u and bt.task_id=t.id))
 )) then raise exception 'INVALID_TASKS'; end if;
 -- Keep retained links (including completed tasks) and their result history intact.
 delete from public.booking_tasks where booking_id=b and user_id=u and not(task_id=any(ids));
 insert into public.booking_tasks(booking_id,user_id,task_id)
 select b,u,x from (select distinct unnest(ids) x) selected
 where not exists(select 1 from public.booking_tasks where booking_id=b and user_id=u and task_id=x);
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'title',t.title,'completed',t.completed) order by t.id),'[]'::jsonb)
 into result from public.booking_tasks bt join public.tasks t on t.user_id=bt.user_id and t.id=bt.task_id where bt.booking_id=b and bt.user_id=u;
 return result;
end $$;
revoke all on function public.update_room_tasks(uuid,bigint[],text,bigint) from public,anon;
grant execute on function public.update_room_tasks(uuid,bigint[],text,bigint) to authenticated;
