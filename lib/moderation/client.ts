import { browserAuth } from '@/lib/supabase/browser';
export async function moderationRequest(url:string,body?:object){
 const {data:{session}}=await browserAuth().auth.getSession();
 if(!session)throw new Error('AUTH_REQUIRED');
 const response=await fetch(url,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${session.access_token}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(25000)});
 const data=await response.json(); if(!response.ok)throw new Error(data.error ?? 'REQUEST_FAILED');return data;
}
export function moderationError(error:unknown){
 const code=(error as Error).message;
 const messages:Record<string,string>={AUTH_REQUIRED:'請先登入。',ADMIN_REQUIRED:'此頁僅限經授權的平台管理員。',MFA_REQUIRED:'請先完成管理員雙重驗證。',NO_SHARED_PRESENCE:'暫時無法確認你們曾同時在房內。你仍可先隱藏對方影音或離開房間，稍後再試。',REPORT_RATE_LIMIT:'送出次數較多，請稍後再試。你仍可先隱藏對方影音或離開房間。',IDEMPOTENCY_CONFLICT:'這筆提交內容已變更，請確認先前結果後再操作。',RESTRICTION_REQUIRED:'請先限制帳號，再終止連線。',REVIEW_TIME_REQUIRED:'請設定未來的複查期限。',PUBLIC_REASON_REQUIRED:'請填寫可公開給當事人的處理理由。'};
 return messages[code] ?? '操作未能確認，請重試；你填寫的內容已保留。';
}
