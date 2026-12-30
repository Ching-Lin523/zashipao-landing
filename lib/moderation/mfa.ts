/** Only allowlisted provider codes reach the UI; never serialize errors, QR secrets or OTPs. */
export function mfaError(error: unknown, stage: string) {
 const e=error as {code?:string;status?:number};
 const messages:Record<string,string>={
 mfa_verification_failed:'驗證碼不符合目前的驗證器。請確認手機使用的是最新綁定，並開啟自動設定日期與時間。',
 mfa_ip_address_mismatch:'驗證期間的網路位址改變了。請保持同一網路，暫停切換 VPN 後重試。',
 mfa_verification_rejected:'驗證請求遭伺服器拒絕，請稍後以新的驗證碼重試。',
 too_many_enrolled_mfa_factors:'綁定數量已達上限，請先處理尚未完成的綁定。',
 mfa_verified_factor_exists:'此驗證器已完成綁定，請重新讀取清單。',
 mfa_challenge_expired:'這次驗證請求已過期，請使用最新驗證碼重試。',
 mfa_factor_not_found:'這筆驗證器已不存在，請重新讀取綁定清單。',
 mfa_factor_name_conflict:'已有同名驗證器，請重新讀取清單。',
 mfa_factor_not_verified:'這筆驗證器尚未完成綁定。',
 mfa_totp_enroll_not_enabled:'此專案尚未開放 TOTP 綁定，請聯絡管理員檢查 Auth 設定。',
 mfa_totp_verify_not_enabled:'此專案尚未開放 TOTP 驗證，請聯絡管理員檢查 Auth 設定。',
 mfa_max_enrolled_factors:'綁定數量已達上限，請先處理尚未完成的綁定。',
 insufficient_aal:'此操作需要先完成既有驗證器的驗證。',
 session_not_found:'登入已失效，請重新登入。',session_expired:'登入已過期，請重新登入。',
 refresh_token_not_found:'登入已失效，請重新登入。',user_not_found:'登入帳號已不存在。',
 over_request_rate_limit:'請求過於頻繁，請稍後再試。',over_email_send_rate_limit:'請稍後再試。',
 account_changed:'登入帳號已變更，請重新載入頁面。',factor_selection_required:'請先設定驗證器。',pending_setup_exists:'已有未完成的設定，請重新載入或使用「重新設定驗證器」。',
 verified_factor_protected:'已完成的驗證器不會在此移除；請先使用既有驗證器登入，再進行帳號復原或更換。',
 verification_incomplete:'尚未取得雙重驗證的登入狀態，請重新讀取並重試。',
 };
 const known=e?.code&&Object.hasOwn(messages,e.code)?e.code:null;
 const message=known?messages[known]:e?.status===429?'請求過於頻繁，請稍後再試。':e?.status===401?'登入已失效，請重新登入。':'服務或網路未能完成操作，請稍後重試。';
 return `${stage}：${message}${known?`（${known}）`:e?.status?`（HTTP ${e.status}）`:''}`;
}
export type MfaFactor={id:string;status:string;factor_type:string;friendly_name?:string;created_at?:string};
export function chooseFactor(factors:MfaFactor[],current:string){
 const totp=factors.filter(f=>f.factor_type==='totp');
 const verified=totp.filter(f=>f.status==='verified').sort((a,b)=>(a.created_at??'').localeCompare(b.created_at??'')||a.id.localeCompare(b.id));
 if(verified.length)return verified.find(f=>f.id===current)?.id??verified[0].id;
 return totp.length===1?totp[0].id:'';
}
/** Pin identity and factor through challenge/verify. No OTP or challenge is retained. */
export async function verifyMfa(client:any,userId:string,factorId:string,code:string){
 if(!factorId)throw {code:'factor_selection_required'};
 const user=await client.auth.getUser();if(user.error)throw user.error;
 if(user.data.user?.id!==userId)throw {code:'account_changed'};
 const challenge=await client.auth.mfa.challenge({factorId});if(challenge.error)throw challenge.error;
 const result=await client.auth.mfa.verify({factorId,challengeId:challenge.data.id,code});if(result.error)throw result.error;
 const assurance=await client.auth.mfa.getAuthenticatorAssuranceLevel();if(assurance.error)throw assurance.error;
 if(assurance.data.currentLevel!=='aal2')throw {code:'verification_incomplete'};
}
/** Never enroll on mount. Reset only unfinished TOTP setup after explicit confirmation. */
export async function setupMfa(client:any,userId:string,reset=false){
 const run=async()=>{
  const read=async()=>{
   const user=await client.auth.getUser();if(user.error)throw user.error;
   if(user.data.user?.id!==userId)throw {code:'account_changed'};
   const result=await client.auth.mfa.listFactors();if(result.error)throw result.error;
   const factors:MfaFactor[]=result.data.all.filter((f:MfaFactor)=>f.factor_type==='totp');
   if(factors.some(f=>f.status==='verified'))throw {code:'verified_factor_protected'};
   return factors;
  };
  let pending=await read();
  if(!reset&&pending.length)throw {code:'pending_setup_exists'};
  if(reset)for(const candidate of pending){
   // Recheck identity/status before each deletion; never use an admin bypass.
   const fresh=await read();
   if(!fresh.some(f=>f.id===candidate.id&&f.status==='unverified'))continue;
   const removed=await client.auth.mfa.unenroll({factorId:candidate.id});if(removed.error)throw removed.error;
  }
  pending=await read();if(pending.length)throw {code:'pending_setup_exists'};
  // Stable unique name also prevents concurrent enrollment in another browser.
  const result=await client.auth.mfa.enroll({factorType:'totp',friendlyName:'雜事房管理員驗證器',issuer:'雜事房'});
  if(result.error)throw result.error;
  return result.data;
 };
 if(typeof navigator!=='undefined'&&navigator.locks)return navigator.locks.request(`zashipao-mfa-setup:${userId}`,run);
 return run();
}
