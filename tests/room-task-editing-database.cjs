// Isolated PostgreSQL fixture. Never connects to Supabase or loads .env.
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{const db=new PGlite();let n=0;const q=(s,p=[])=>db.query(s,p);const check=(a,b)=>{assert.deepEqual(a,b);n++;};
try {
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function public.assert_account_available(uuid) returns void language plpgsql as $$begin if current_setting('test.restricted',true)='yes' then raise exception 'ACCOUNT_RESTRICTED'; end if;end$$;
 create table sessions(id uuid primary key,starts_at timestamptz,ends_at timestamptz,is_published boolean);
 create table bookings(id uuid primary key,user_id uuid,session_id uuid);
 create table tasks(user_id uuid,id bigint,title text,completed boolean default false,archived boolean default false,primary key(user_id,id));
 create table booking_tasks(booking_id uuid,user_id uuid,task_id bigint,primary key(booking_id,task_id),foreign key(user_id,task_id) references tasks(user_id,id));
 create table session_results(booking_id uuid primary key,finished_at timestamptz,ends_at timestamptz);
 create table session_result_tasks(booking_id uuid,task_id bigint,title text,completed boolean,primary key(booking_id,task_id));
 create table recurring_goals(id uuid,user_id uuid,time_zone text);
 alter table tasks add recurring_goal_id uuid, add period_start date, add period_end date;
 grant usage on schema public,auth to authenticated,anon;`);
 const baseline=fs.readFileSync('supabase/migrations/202612190001_production_schema_baseline.sql','utf8');
 for(const name of ['track_result_assignment','check_booking_task_period']) {
 const start=baseline.indexOf('CREATE OR REPLACE FUNCTION "public"."'+name+'"');
 await db.exec(baseline.slice(start,baseline.indexOf('$$;',start)+3));
 }
 await db.exec(`create trigger results after insert or delete on booking_tasks for each row execute function track_result_assignment(); create trigger periods before insert on booking_tasks for each row execute function check_booking_task_period();`);
 await db.exec(fs.readFileSync('supabase/migrations/202612300001_room_task_editing.sql','utf8'));
 const u='00000000-0000-4000-8000-000000000001',v='00000000-0000-4000-8000-000000000002',s='00000000-0000-4000-8000-000000000003',b='00000000-0000-4000-8000-000000000004';
 await q("select set_config('test.uid',$1,false)",[u]);
 await q("insert into sessions values($1,now()-interval '5 minutes',now()+interval '50 minutes',true)",[s]);
 await q('insert into bookings values($1,$2,$3)',[b,u,s]);
 await q("insert into session_results values($1,null,now()+interval '50 minutes')",[b]);
 await q("insert into tasks(user_id,id,title,completed) values($1,1,'own',false),($1,2,'completed',true),($2,3,'private',false)",[u,v]);
 const save=async(ids,title=null,id=null)=>(await q('select update_room_tasks($1,$2,$3,$4) data',[s,ids,title,id])).rows[0].data;
 const rejects=async(fn,code)=>{await assert.rejects(fn,new RegExp(code));n++;};
 await db.exec('set role authenticated');
 check((await save([1])).map(t=>t.id),[1]);
 check((await save([1],'new',4)).map(t=>t.id),[1,4]);
 check((await save([1],'new',4)).map(t=>t.id),[1,4]); // retry has no duplicates
 await rejects(()=>save([3]),'INVALID_TASKS');
 await rejects(()=>save([2]),'INVALID_TASKS');
 await rejects(()=>save([3],'rollback',5),'INVALID_TASKS');
 await db.exec('reset role');
 check((await q('select count(*)::int n from tasks where id=5')).rows[0].n,0);
 await q('update tasks set completed=true where user_id=$1 and id=1',[u]);
 await db.exec('set role authenticated');check((await save([1,4])).length,2);
 check(await save([]),[]);
 await db.exec('reset role');
 check((await q('select count(*)::int n from tasks where user_id=$1',[u])).rows[0].n,3);
 check((await q('select count(*)::int n from session_result_tasks')).rows[0].n,0);
 // Recurring task period guard is retained, including transactional new-task rollback.
 await q("insert into recurring_goals values($1,$2,'UTC')",[s,u]);
 await q("insert into tasks(user_id,id,title,recurring_goal_id,period_start,period_end) values($1,6,'future',$2,current_date+7,current_date+14)",[u,s]);
 await rejects(()=>save([6],'rollback period',7),'TASK_OUTSIDE_PERIOD');
 check((await q('select count(*)::int n from tasks where id=7')).rows[0].n,0);
 await q("update tasks set period_start=current_date-1,period_end=current_date+5 where user_id=$1 and id=6",[u]);
 check((await save([6])).map(t=>t.id),[6]);
 await save([]);
 check((await q('select recurring_goal_id from tasks where user_id=$1 and id=6',[u])).rows[0].recurring_goal_id,s);
 check((await q('select count(*)::int n from recurring_goals')).rows[0].n,1);

 await q("select set_config('test.uid',$1,false)",[v]);await rejects(()=>save([]),'BOOKING_REQUIRED');
 await q("select set_config('test.uid','',false)");await rejects(()=>save([]),'AUTH_REQUIRED');
 await q("select set_config('test.uid',$1,false)",[u]);
 await db.exec("select set_config('test.restricted','yes',false)");await rejects(()=>save([]),'ACCOUNT_RESTRICTED');
 await db.exec("select set_config('test.restricted','no',false);update session_results set finished_at=now()");await rejects(()=>save([]),'PARTICIPATION_ENDED');
 await db.exec("update session_results set finished_at=null;update sessions set ends_at=now()-interval '1 second'");await rejects(()=>save([]),'SESSION_ENDED');
 await db.exec("update sessions set ends_at=now()+interval '1 hour',starts_at=now()+interval '1 minute'");await rejects(()=>save([]),'SESSION_NOT_STARTED');
 await db.exec('update sessions set is_published=false');await rejects(()=>save([]),'SESSION_CLOSED');
 await db.exec('set role anon');await rejects(()=>save([]),'permission denied');
 console.log(`PASS ${n} room task database checks (isolated fixture)`);
}finally{await db.close();}})().catch(e=>{console.error(e.message);process.exitCode=1;});
