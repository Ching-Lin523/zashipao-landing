-- Draft: validate in isolated DB before deploying. Never backfill invented completion dates.
begin;
alter table public.tasks add column completed_at timestamptz;
create table public.task_completion_undo (
 user_id uuid not null references auth.users(id) on delete cascade,
 task_id bigint not null,
 token uuid not null default gen_random_uuid(),
 completed_at timestamptz not null,
 expires_at timestamptz not null,
 booking_ids uuid[] not null default '{}',
 primary key(user_id,task_id),
 foreign key(user_id,task_id) references public.tasks(user_id,id) on delete cascade
);
alter table public.task_completion_undo enable row level security;
revoke all on public.task_completion_undo from public,anon,authenticated;
grant select on public.task_completion_undo to authenticated;
create policy "Read own unexpired completion undo" on public.task_completion_undo
 for select to authenticated using (user_id=auth.uid() and expires_at>clock_timestamp());

create function public.stamp_task_completion() returns trigger
language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
   new.completed_at := case when new.completed then clock_timestamp() else null end;
 elsif new.completed is distinct from old.completed then
   new.completed_at := case when new.completed then clock_timestamp() else null end;
 else new.completed_at := old.completed_at;
 end if;
 return new;
end $$;
create trigger stamp_task_completion before insert or update on public.tasks
 for each row execute function public.stamp_task_completion();

create function public.detach_completed_task() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_ids uuid[];
begin
 if new.completed is not distinct from old.completed then return new; end if;
 delete from public.task_completion_undo where user_id=new.user_id and task_id=new.id;
 if not new.completed then return new; end if;
 -- Lock schedules before checking the cutoff. Concurrent conflicts roll back the whole write.
 perform s.id from public.sessions s join public.bookings b on b.session_id=s.id
 join public.booking_tasks bt on bt.booking_id=b.id
 where bt.user_id=new.user_id and bt.task_id=new.id and s.starts_at>clock_timestamp()
 order by s.id for update of s,b;
 with removed as (
 delete from public.booking_tasks bt using public.bookings b,public.sessions s
 where bt.booking_id=b.id and b.session_id=s.id and bt.user_id=new.user_id
 and bt.task_id=new.id and b.user_id=new.user_id and s.starts_at>clock_timestamp()
 returning bt.booking_id
 ) select coalesce(array_agg(booking_id),'{}'::uuid[]) into v_ids from removed;
 insert into public.task_completion_undo(user_id,task_id,completed_at,expires_at,booking_ids)
 values(new.user_id,new.id,new.completed_at,clock_timestamp()+interval '2 minutes',v_ids);
 return new;
end $$;
create trigger detach_completed_task after update of completed on public.tasks
 for each row execute function public.detach_completed_task();

create function public.undo_task_completion(p_task_id bigint,p_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_task public.tasks%rowtype;
 v_undo public.task_completion_undo%rowtype; v_restored integer; v_time timestamptz;
begin
 if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_task from public.tasks where user_id=v_user and id=p_task_id for update;
 if not found then raise exception 'TASK_NOT_FOUND'; end if;
 select * into v_undo from public.task_completion_undo where user_id=v_user and task_id=p_task_id for update;
 if not found or v_undo.token<>p_token or v_undo.expires_at<=clock_timestamp()
 or not v_task.completed or v_task.completed_at is distinct from v_undo.completed_at
 then raise exception 'UNDO_EXPIRED'; end if;
 if v_task.archived then raise exception 'TASK_ARCHIVED'; end if;
 perform s.id from public.sessions s join public.bookings b on b.session_id=s.id
 where b.id=any(v_undo.booking_ids) and b.user_id=v_user order by s.id for update of s,b;
 v_time:=clock_timestamp();
 if v_undo.expires_at<=v_time then raise exception 'UNDO_EXPIRED'; end if;
 -- Undo must not alter progress in rooms that have already started.
 perform set_config('app.task_completion_undo','on',true);
 update public.tasks set completed=false where user_id=v_user and id=p_task_id;
 perform set_config('app.task_completion_undo','off',true);
 insert into public.booking_tasks(booking_id,user_id,task_id)
 select b.id,v_user,p_task_id from public.bookings b join public.sessions s on s.id=b.session_id
 where b.id=any(v_undo.booking_ids) and b.user_id=v_user and s.starts_at>clock_timestamp()
 on conflict do nothing;
 get diagnostics v_restored = row_count;
 return jsonb_build_object('restored_count',v_restored,'skipped_count',cardinality(v_undo.booking_ids)-v_restored);
end $$;
-- Preserve existing room progress when undoing from the task list.
-- The undo RPC uses a transaction-local flag only visible to these database functions.
create or replace function public.track_result_task() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 update public.session_result_tasks rt set title=new.title,completed=new.completed
 from public.session_results r where r.booking_id=rt.booking_id and r.user_id=new.user_id
 and rt.task_id=new.id and r.finished_at is null and r.ends_at>clock_timestamp()
 and (coalesce(current_setting('app.task_completion_undo',true),'')<>'on' or r.starts_at>clock_timestamp());
 return new;
end $$;
revoke all on function public.stamp_task_completion(),public.detach_completed_task(),public.undo_task_completion(bigint,uuid) from public,anon,authenticated;
grant execute on function public.undo_task_completion(bigint,uuid) to authenticated;
commit;
