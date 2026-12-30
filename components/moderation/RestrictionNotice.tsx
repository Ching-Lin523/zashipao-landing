'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { browserAuth } from '@/lib/supabase/browser';
export function RestrictionNotice(){
 const path=usePathname(),router=useRouter();
 useEffect(()=>{
  if(!/^\/(sessions|my-sessions|room|waiting)(\/|$)/.test(path))return;
  let active=true,busy=false;
  const check=async()=>{if(busy)return;busy=true;try{const {data:{session}}=await browserAuth().auth.getSession();if(!session)return;const {data,error}=await browserAuth().rpc('my_account_restriction');if(active&&!error&&data)router.replace('/account-status');}finally{busy=false;}};
  void check();const timer=setInterval(check,15000);window.addEventListener('focus',check);return()=>{active=false;clearInterval(timer);window.removeEventListener('focus',check);};
 },[path,router]);return null;
}
