// Run against a schema-only dump using CHAT_BASE_SCHEMA and PGLITE_MODULE. No live DB access.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');const fs=require('fs');const assert=require('assert/strict');const {randomUUID}=require('crypto');
(async()=>{const db=new PGlite();const q=async(s,p=[]) => (await db.query(s,p)).rows;try{
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
await db.exec(fs.readFileSync(process.env.CHAT_BASE_SCHEMA,'utf8').split('\n').filter(l=>!l.startsWith('\\')).join('\n'));
await db.exec(fs.readFileSync('supabase/migrations/202611230001_guided_rooms.sql','utf8'));
await db.exec(fs.readFileSync('supabase/migrations/202612030001_creator_optional_booking_tasks.sql','utf8'));
await db.exec('set search_path=public');
const u=randomUUID(),o=randomUUID();
await q('insert into auth.users(id) values($1),($2)',[u,o]);
await q('insert into hosting_eligibility(user_id) values($1)',[u]);
await q("select set_config('request.jwt.claim.sub',$1,false)",[u]);
const s=(await q("select create_guided_session('quiet',now()+interval '1 day','{}','test') as id"))[0].id;
const b=(await q('select id from bookings where session_id=$1',[s]))[0].id;
assert.ok(b);
assert.equal((await q('select count(*)::int as n from booking_tasks where booking_id=$1',[b]))[0].n,0);
assert.equal((await q('select count(*)::int as n from session_results where booking_id=$1',[b]))[0].n,1);
await assert.rejects(()=>q("select create_guided_session('quiet',now()+interval '1 day','{}','overlap')"),/BOOKING_TIME_CONFLICT/);
await q("insert into tasks(user_id,id,title) values($1,12345,'private task')",[u]);
await q('select update_booking_tasks($1,array[12345]::bigint[])',[b]);
assert.equal((await q('select count(*)::int as n from booking_tasks where booking_id=$1',[b]))[0].n,1);
await q("select set_config('request.jwt.claim.sub',$1,false)",[o]);
await assert.rejects(()=>q("select book_session($1,'{}')",[s]),/TASKS_REQUIRED/);
await assert.rejects(()=>q("select create_guided_session('quiet',now()+interval '2 days','{}','locked')"),/HOSTING_LOCKED/);
await assert.rejects(()=>q('select update_booking_tasks($1,array[12345]::bigint[])',[b]),/BOOKING_NOT_FOUND/);
console.log('PASS creator empty booking, result creation, conflict, later task selection, participant requirement and ownership');
}finally{await db.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
