// Isolated PostgreSQL fixture; never connects to a live database.
const {PGlite}=require(process.env.PGLITE_MODULE||'@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
(async()=>{const db=new PGlite();const q=(s,p=[])=>db.query(s,p);try{
await db.exec(fs.readFileSync('tests/fixtures/hosting-base.sql','utf8'));
for(const file of ['202611230001_guided_rooms.sql','202611230002_host_fallback.sql'])await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
await db.exec(`create function public.book_session(p_session_id uuid,p_task_ids bigint[]) returns uuid language plpgsql as $$ declare b uuid; begin insert into public.bookings(user_id,session_id) values(auth.uid(),p_session_id) returning id into b;return b;end $$;
create function public.cancel_booking(p_booking_id uuid) returns void language plpgsql as $$ declare v_user uuid:=auth.uid();v_session public.sessions%rowtype;begin select s.* into v_session from sessions s join bookings b on b.session_id=s.id where b.id=p_booking_id;if v_session.starts_at <= clock_timestamp() then raise exception 'SESSION_STARTED';end if;delete from bookings where id=p_booking_id and user_id=v_user;end $$;`);
await db.exec(fs.readFileSync('supabase/migrations/202612050002_creator_session_management.sql','utf8'));
const u=randomUUID(),o=randomUUID();await q('insert into auth.users(id) values($1),($2)',[u,o]);await q('insert into hosting_eligibility(user_id) values($1)',[u]);
const login=id=>q("select set_config('request.jwt.claim.sub',$1,false)",[id]);await login(u);
const make=async(day,kind='hosted')=>(await q("select create_guided_session($1,date_trunc('day',now())+($2::int * interval '1 day'),'{}','test') as id",[kind,day])).rows[0].id;
const manage=(id,action,others,start=null)=>q('select manage_created_session($1,$2,$3,$4)',[id,action,others,start]);
const a=await make(2),b=await make(3),c=await make(4);
await assert.rejects(()=>make(5),/HOSTING_LIMIT/);
await manage(a,'reschedule',0,new Date(Date.now()+6*86400000).toISOString());
await assert.rejects(()=>manage(a,'reschedule',0,(new Date(Date.now()-1000)).toISOString()),/INVALID_START/);
await assert.rejects(()=>q('select cancel_booking(id) from bookings where session_id=$1',[a]),/CREATOR_MANAGEMENT_REQUIRED/);
await q('insert into bookings(user_id,session_id) values($1,$2)',[o,b]);
await assert.rejects(()=>manage(b,'exit',0),/PARTICIPANTS_CHANGED/);
await assert.rejects(()=>manage(b,'reschedule',1,new Date(Date.now()+7*86400000).toISOString()),/HAS_PARTICIPANTS/);
await login(o);await assert.rejects(()=>manage(b,'exit',1),/NOT_CREATOR/);await assert.rejects(()=>make(8),/HOSTING_LOCKED/);await login(u);
await manage(b,'exit',1);
assert.equal((await q('select room_kind from sessions where id=$1',[b])).rows[0].room_kind,'quiet');
assert.equal((await q('select count(*)::int as n from bookings where session_id=$1 and user_id=$2',[b,o])).rows[0].n,1);
await assert.rejects(()=>make(5),/HOSTING_LIMIT/); // Exiting does not bypass the creator limit.
await manage(c,'exit',0);assert.equal((await q('select is_published from sessions where id=$1',[c])).rows[0].is_published,false);
const d=await make(5,'quiet');await q("update sessions set starts_at=now()-interval '5 minutes',ends_at=now()+interval '50 minutes' where id=$1",[d]);
await assert.rejects(()=>manage(d,'reschedule',0,new Date(Date.now()+8*86400000).toISOString()),/SESSION_STARTED/);
await manage(d,'exit',0);assert.equal((await q('select is_published from sessions where id=$1',[d])).rows[0].is_published,true);
console.log('PASS creator limit, cancellation, rescheduling, participant preservation, stale count, ownership, legacy bypass and started-room rules');
}finally{await db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
