-- Read-only: no user data, secrets, or schema changes.
select 'columns' as section, coalesce(jsonb_agg(jsonb_build_object(
  'table',table_name,'column',column_name,'type',data_type,'nullable',is_nullable)), '[]'::jsonb) as details
from information_schema.columns where table_schema='public'
  and table_name in ('sessions','bookings','tasks','session_results','hosting_eligibility','hosting_notification_outbox','session_attendance','attendance_events','reconciled_attendance','attendance_release_gate')
union all
select 'functions',coalesce(jsonb_agg(jsonb_build_object('name',p.proname,'arguments',pg_get_function_identity_arguments(p.oid),
 'definition',pg_get_functiondef(p.oid))),'[]'::jsonb)
from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'
 and p.proname in ('get_session_room','get_session_room_before_guidance','book_session','list_available_sessions','get_hosting_status','create_guided_session','record_attendance_event','claim_hosting_email','finish_hosting_email')
union all
select 'policies',coalesce(jsonb_agg(to_jsonb(p)),'[]'::jsonb) from pg_policies p where schemaname='public'
union all
select 'triggers',coalesce(jsonb_agg(jsonb_build_object('table',c.relname,'definition',pg_get_triggerdef(t.oid))),'[]'::jsonb)
from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and not t.tgisinternal;
