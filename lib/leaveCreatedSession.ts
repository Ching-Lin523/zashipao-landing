import { browserAuth } from './supabase/browser';
import { creatorExitCopy, creatorManagementError } from './creatorSessionManagement';

// Only an explicit Leave action relinquishes the creator's booking.
// Navigation, connection loss and tab closure keep the reservation for re-entry.
export async function leaveCreatedSession(sessionId: string): Promise<boolean> {
  const db=browserAuth();
  const {data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user)throw new Error('請重新登入。');
  const {data:session,error}=await db.from('sessions').select('creator_id,room_kind,ends_at').eq('id',sessionId).single();
  if(error)throw new Error('無法確認場次，請再試一次。');
  if(session.creator_id!==user.id||Date.parse(session.ends_at)<=Date.now())return true;
  const {data, error:countError}=await db.rpc('my_session_counts');
  const row=data?.find((item:{session_id:string})=>item.session_id===sessionId);
  if(countError||!row)throw new Error('無法確認報名人數，請再試一次。');
  const others=Math.max(0,Number(row.booked_count)-1);
  if(!window.confirm(creatorExitCopy(others,session.room_kind==='hosted',true)))return false;
  const result=await db.rpc('manage_created_session',{p_session_id:sessionId,p_action:'exit',p_expected_others:others,p_starts_at:null});
  if(result.error)throw new Error(creatorManagementError(result.error.message));
  window.dispatchEvent(new Event('zashipao-bookings-updated'));
  return true;
}
