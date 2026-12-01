-- Allow optional reflection after the session starts without finalizing participation or task snapshots.
begin;
alter table public.session_reflections alter column progress drop not null;
create or replace function public.session_reflection(p_session_id uuid, p_progress text default null, p_next_step text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_booking uuid; v_result jsonb; v_task bigint; v_next text := trim(coalesce(p_next_step,''));
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if not exists (select 1 from public.bookings where session_id=p_session_id and user_id=auth.uid()) then raise exception 'BOOKING_REQUIRED'; end if;
  if exists (select 1 from public.sessions where id=p_session_id and starts_at>clock_timestamp()) then raise exception 'SESSION_NOT_STARTED'; end if;
  select booking_id into strict v_booking from public.session_results where session_id=p_session_id and user_id=auth.uid() for update;
  if p_progress is not null or p_next_step is not null then
    if (p_progress is not null and p_progress not in ('done','partial','pause')) or char_length(v_next)>500 then raise exception 'INVALID_REFLECTION'; end if;
    select next_task_id into v_task from public.session_reflections where booking_id=v_booking;
    if v_next <> '' then
      if v_task is not null then
        update public.tasks set title=v_next where user_id=auth.uid() and id=v_task;
        if not found then v_task := null; end if;
      end if;
      if v_task is null then
        loop
          v_task := floor(extract(epoch from clock_timestamp())*1000000)::bigint;
          insert into public.tasks(user_id,id,title) values(auth.uid(),v_task,v_next) on conflict(user_id,id) do nothing;
          exit when found;
        end loop;
      end if;
    end if;
    insert into public.session_reflections(booking_id,user_id,progress,next_step,next_task_id)
    values(v_booking,auth.uid(),p_progress,v_next,v_task)
    on conflict(booking_id) do update set progress=excluded.progress,next_step=excluded.next_step,next_task_id=excluded.next_task_id,updated_at=now();
  end if;
  select jsonb_build_object('progress',progress,'next_step',next_step,'next_task_id',next_task_id) into v_result from public.session_reflections where booking_id=v_booking and user_id=auth.uid();
  return v_result;
end;
$$;
create or replace function public.session_review_tasks(p_session_id uuid, p_complete_task bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.session_results%rowtype; result jsonb;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into r from public.session_results where session_id=p_session_id and user_id=auth.uid() for update;
 if not found then raise exception 'BOOKING_REQUIRED'; end if;
 if r.starts_at>clock_timestamp() then raise exception 'SESSION_NOT_STARTED'; end if;
 if p_complete_task is not null then
  if not exists(select 1 from public.session_result_tasks where booking_id=r.booking_id and task_id=p_complete_task) then raise exception 'INVALID_TASKS'; end if;
  -- Explicit correction by this participant; never rewrite other historical sessions.
  update public.tasks set completed=true where user_id=auth.uid() and id=p_complete_task;
  update public.session_result_tasks set completed=true where booking_id=r.booking_id and task_id=p_complete_task;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',task_id,'title',title,'completed',completed) order by task_id),'[]'::jsonb) into result from public.session_result_tasks where booking_id=r.booking_id;
 return jsonb_build_object('title',r.title,'starts_at',r.starts_at,'ends_at',r.ends_at,'ongoing',r.ends_at>clock_timestamp(),'tasks',result);
end; $$;
revoke all on function public.session_review_tasks(uuid,bigint) from public,anon;
grant execute on function public.session_review_tasks(uuid,bigint) to authenticated;
commit;
