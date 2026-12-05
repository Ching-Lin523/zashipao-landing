'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
export function HostingEntry() {
  const [state, setState] = useState<{eligible:boolean; count:number; pending:number} | 'loading' | 'guest' | 'error'>('loading');
  useEffect(() => {
    let active = true, generation = 0;
    const load = async () => {
      const token = ++generation;
      setState('loading');
      try {
        const db = browserAuth();
        const {data:{user},error} = await db.auth.getUser();
        if (!active || token !== generation) return;
        if (!user) { setState('guest'); return; }
        if (error) throw error;
        const result = await db.rpc('get_hosting_status');
        if (!active || token !== generation) return;
        if (result.error || typeof result.data?.eligible !== 'boolean' || !Number.isInteger(result.data?.qualifying_sessions)) throw new Error('Unavailable');
        setState({eligible:result.data.eligible,count:Math.max(0,Math.min(5,result.data.qualifying_sessions)),pending:result.data.pending_sessions ?? 0});
      } catch { if (active && token === generation) setState('error'); }
    };
    void load();
    const {data:{subscription}} = browserAuth().auth.onAuthStateChange(event => {
      if (event === 'INITIAL_SESSION') return;
      ++generation; setState('loading');
      // Auth callbacks must finish before another auth request begins.
      window.setTimeout(() => { if (active) void load(); },0);
    });
    window.addEventListener('focus',load);
    return () => { active=false; ++generation; subscription.unsubscribe(); window.removeEventListener('focus',load); };
  },[]);
  if (typeof state === 'object') return <Link href="/sessions/new" className={`inline-flex min-h-11 items-center rounded-lg px-4 py-2 text-sm ${state.eligible ? 'border border-forest font-bold text-forest' : 'text-muted underline'}`}>{state.eligible ? '＋ 開房間' : `${state.count >= 5 ? "開房資格待開放" : `開房資格進度：${state.count}／5 場`}${state.pending > 0 ? "（另有出席紀錄待對帳）" : ""}`}</Link>;
  if (state === 'guest') return <Link href="/login" className="text-sm text-muted underline">登入查看開房資格</Link>;
  return <span role="status" className="text-sm text-muted">{state === 'loading' ? '正在確認開房資格…' : '開房資格暫時無法載入'}</span>;
}
