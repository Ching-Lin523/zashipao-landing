-- Read-only inventory; no user rows or credentials. Run in SQL Editor.
begin transaction read only;
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns where table_schema='public'
and table_name in ('profiles','user_preferences','tasks','weekly_goals','recurring_goals','sessions','bookings','booking_tasks','session_results','session_result_tasks')
order by table_name,ordinal_position;
select c.relname as table_name,c.relrowsecurity as rls_enabled,c.relforcerowsecurity as force_rls
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' order by c.relname;
select tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' order by tablename,policyname;
select table_name,grantee,privilege_type from information_schema.role_table_grants
where table_schema='public' and grantee in ('anon','authenticated','PUBLIC') order by table_name,grantee;
select tablename,indexname,indexdef from pg_indexes where schemaname='public' and tablename in ('tasks','weekly_goals','sessions','bookings','booking_tasks');
select c.relname as table_name,con.conname,pg_get_constraintdef(con.oid) as definition
from pg_constraint con join pg_class c on c.oid=con.conrelid join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' order by c.relname,con.conname;
select p.proname,pg_get_function_identity_arguments(p.oid) as arguments,p.prosecdef as security_definer,p.proconfig,p.proacl,pg_get_functiondef(p.oid) as definition
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.prokind='f'
and (p.proname like '%weekly%' or p.proname like '%task%' or p.proname like '%session%' or p.proname like '%booking%');
select event_object_table,trigger_name,action_statement from information_schema.triggers where trigger_schema='public';
-- Presence only: manual SQL execution may not create a migration ledger entry.
select to_regclass('supabase_migrations.schema_migrations') as migration_ledger;
commit;
