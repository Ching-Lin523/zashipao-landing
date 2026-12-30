'use client';
import {useEffect,useRef,useState} from 'react';
import {browserAuth} from '@/lib/supabase/browser';
import {chooseFactor,mfaError,verifyMfa,setupMfa,type MfaFactor} from '@/lib/moderation/mfa';
import {SafetyDialog} from './SafetyDialog';
const button='min-h-11 rounded-lg border border-forest px-4 text-sm font-bold text-forest disabled:opacity-50';
const input='w-full rounded-lg border border-border bg-paper px-3 py-2 text-sm';
export function AdminMfa({onVerified}:{onVerified:()=>void}){
 const [factors,setFactors]=useState<MfaFactor[]>([]),[factor,setFactor]=useState(''),[qr,setQr]=useState(''),[code,setCode]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(true),[confirm,setConfirm]=useState(false),[ready,setReady]=useState(false);
 const user=useRef(''),lock=useRef(false),alive=useRef(false),epoch=useRef(0);
 async function read(){
  const generation=++epoch.current;setBusy(true);setError('');
  try{
   const client=browserAuth();const result=await client.auth.getUser();if(result.error)throw result.error;
   if(!result.data.user)throw {code:'session_not_found'};
   const response=await client.auth.mfa.listFactors();if(response.error)throw response.error;
   if(!alive.current||generation!==epoch.current)return;
   if(user.current&&user.current!==result.data.user.id){setQr('');setCode('');setFactor('');}
   user.current=result.data.user.id;
   const items=response.data.all.filter(f=>f.factor_type==='totp');if(items.some(f=>f.status==='verified'))setQr('');setFactors(items);setFactor(previous=>chooseFactor(items,previous));setReady(true);
  }catch(e){if(alive.current&&generation===epoch.current){setReady(false);setError(mfaError(e,'讀取驗證器失敗'));}}
  finally{if(alive.current&&generation===epoch.current)setBusy(false);}
 }
 useEffect(()=>{alive.current=true;void read();return()=>{alive.current=false;epoch.current++;};},[]);
 async function act(stage:string,run:()=>Promise<void>){
  if(lock.current||busy)return;lock.current=true;setBusy(true);setError('');epoch.current++;
  try{await run();}catch(e){if(alive.current)setError(mfaError(e,stage));}
  finally{lock.current=false;if(alive.current)setBusy(false);}
 }
 function acceptEnrollment(data:{id:string;totp:{qr_code:string}}){
  if(!alive.current)return;setFactor(data.id);setQr(data.totp.qr_code);setCode('');setConfirm(false);
  setFactors([{id:data.id,status:'unverified',factor_type:'totp',created_at:new Date().toISOString()}]);
 }
 const selected=factors.find(f=>f.id===factor);
 return <section className="mt-6 max-w-md space-y-4"><h2 className="text-xl font-bold">管理員雙重驗證</h2>
 <p className="text-sm leading-7 text-muted">請輸入手機驗證器上的六位數驗證碼。首次使用時，請先設定驗證器。</p>
 {!ready&&busy&&<p role="status">正在讀取驗證器…</p>}
 {ready&&!factors.length&&<button disabled={busy} className={button} onClick={()=>void act('設定失敗',async()=>{acceptEnrollment(await setupMfa(browserAuth(),user.current));})}>設定驗證器</button>}
 {ready&&factors.length>1&&!selected&&<p className="text-sm leading-7 text-muted">先前的驗證器設定尚未完成。請點「重新設定驗證器」，掃描新的 QR Code 後完成驗證。</p>}
 {qr&&<><img src={qr} alt="請用自己的驗證器掃描，請勿分享 QR Code" width={200} height={200}/><p className="text-sm text-muted">請掃描這張新的 QR Code，再輸入對應驗證碼。舊的綁定項目不適用。</p></>}
 {selected?.status==='unverified'&&!qr&&<p className="text-sm leading-7 text-muted">設定尚未完成。若已掃描，可直接輸入驗證碼；需要新的 QR Code 時，請點「重新設定驗證器」。</p>}
 {factor&&ready&&<form className="space-y-3" onSubmit={e=>{e.preventDefault();const chosen=factor,otp=code;void act('驗證失敗',async()=>{try{await verifyMfa(browserAuth(),user.current,chosen,otp);if(alive.current){setQr('');onVerified();}}finally{if(alive.current)setCode('');}});}}>
 <label className="block text-sm">六位數驗證碼<input disabled={busy} className={`${input} mt-2`} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" required maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,''))}/></label><button disabled={busy} className={button}>{busy?'處理中…':'完成驗證'}</button></form>}
 {ready&&factors.some(f=>f.status==='unverified')&&!factors.some(f=>f.status==='verified')&&<button disabled={busy} className={`${button} block`} onClick={()=>setConfirm(true)}>重新設定驗證器</button>}
 {error&&<button disabled={busy} className="min-h-11 text-sm text-forest underline disabled:opacity-50" onClick={()=>void read()}>重新載入</button>}
 {error&&<p role="alert" className="text-sm leading-7 text-terracotta">{error}</p>}
 {confirm&&<SafetyDialog title="重新設定驗證器？" onClose={()=>{if(!busy)setConfirm(false);}}><p className="mt-4 text-sm leading-7 text-muted">將清除舊的未完成設定，並產生一張新的 QR Code。請親自重新掃描，舊驗證碼將不再適用。已完成綁定的驗證器不會移除。</p>{error&&<p role="alert" className="mt-3 text-sm text-terracotta">{error}</p>}<div className="mt-5 flex gap-3"><button disabled={busy} className={button} onClick={()=>setConfirm(false)}>取消</button><button disabled={busy} className={button} onClick={()=>void act('重新綁定失敗',async()=>{setQr('');setCode('');setFactor('');const data=await setupMfa(browserAuth(),user.current,true);acceptEnrollment(data);})}>{busy?'處理中…':'確認重新設定'}</button></div></SafetyDialog>}
 </section>;
}
