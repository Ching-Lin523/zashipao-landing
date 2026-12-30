'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
export function AccountRestriction(){
 const [data,setData]=useState<{action:string;reason:string;expires_at:string|null;review_at:string|null}|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 useEffect(()=>{void browserAuth().rpc('my_account_restriction').then(({data,error})=>{setLoading(false);if(error)setError('無法讀取帳號狀態，請先登入後重新整理。');else setData(data);});},[]);
 return <main className="mx-auto max-w-xl px-6 py-16"><Link className="text-forest" href="/">雜事房</Link>{loading?<p className="mt-6" role="status">確認帳號狀態中…</p>:error?<p className="mt-6" role="alert">{error}</p>:data?<><h1 className="mt-8 text-3xl font-bold">{data.action==='investigation'?'你的帳號目前暫時受限':data.action==='permanent'?'你的帳號已停權':'你的帳號已暫時停權'}</h1><p className="mt-5 leading-8 text-muted">{data.action==='investigation'?'調查期間，你目前無法預約、參加或建立場次。':'由於違反雜事房社群守則，你目前無法預約、參加或建立場次。'}</p><h2 className="mt-6 font-bold">{data.action==='investigation'?'限制原因':'停權原因'}</h2><p className="mt-2 whitespace-pre-wrap break-words leading-7">{data.reason}</p><h2 className="mt-6 font-bold">恢復時間</h2><p className="mt-2">{data.expires_at?new Date(data.expires_at).toLocaleString('zh-TW'):'永久停權，無自動恢復時間'}</p><p className="mt-6 leading-7 text-muted">如果你認為此次處理有誤，可以透過客服信箱提出申訴。</p><Link className="mt-6 inline-flex min-h-12 items-center rounded-lg bg-coral px-5 font-bold" href="/contact">聯絡我們</Link></>:<><h1 className="mt-8 text-2xl font-bold">你的帳號目前沒有有效的限制</h1><Link href="/sessions" className="mt-6 inline-block text-forest underline">查看可預約場次</Link></>}</main>;
}
