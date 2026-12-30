import { NextRequest } from 'next/server';
import { authenticated, body, failure, reply, videoService } from '@/lib/moderation/server';
import { deliverModerationEmail } from '@/lib/moderation/email';
import { uuid } from '@/lib/moderation/shared';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: NextRequest,{params}:{params:{id:string}}) {
 try { const {db}=await authenticated(request,true); if(!uuid.test(params.id))return reply({error:'NOT_FOUND'},404);
 const {data,error}=await db.rpc('moderation_detail',{p_report:params.id});if(error)throw error;return reply(data);
 }catch(e){return failure(e);}
}
export async function POST(request:NextRequest,{params}:{params:{id:string}}){
 try{
  const {db}=await authenticated(request,true); if(!uuid.test(params.id))return reply({error:'NOT_FOUND'},404);
  const x=await body(request);
  if(!x || !uuid.test(x.requestId ?? '') || typeof x.reason!=='string' || !x.value || typeof x.value!=='object')return reply({error:'INVALID_REPORT'},400);
  if(x.operation==='disconnect'){
   const authorized=await db.rpc('moderation_disconnect',{p_report:params.id,p_reason:x.reason});if(authorized.error)throw authorized.error;
   let failed=0;
   for(const id of authorized.data.sessions){try{await videoService().removeParticipant(`session-${id}`,authorized.data.target_id);}catch{failed++;}}
   const logged=await db.rpc('moderation_disconnect',{p_report:params.id,p_reason:x.reason,p_result:failed?'provider_failed':'completed'});
   return reply({saved:true,failed,auditPending:!!logged.error},failed?502:200);
  }
  const {data,error}=await db.rpc('moderation_update',{p_report:params.id,p_request:x.requestId,p_operation:x.operation,p_value:x.value,p_reason:x.reason});if(error)throw error;
  if(x.operation==='retry_email'){try{await deliverModerationEmail();}catch{ /* status in outbox */ }}
  return reply(data);
 }catch(e){return failure(e);}
}
