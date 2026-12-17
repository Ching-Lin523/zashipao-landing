'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { HostingEligibilityDialog } from './HostingEligibilityDialog';
import { browserAuth } from '@/lib/supabase/browser';
export function HostingEntry() {
  const [state, setState] = useState<{eligible:boolean; count:number; pending:number} | 'loading' | 'guest' | 'error'>('loading');
  const entryButton = useRef<HTMLButtonElement>(null);
  const closeDialog = () => { setOpen(false); requestAnimationFrame(() => entryButton.current?.focus({ preventScroll: true })); };
  const [open, setOpen] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true, generation = 0;
    const load = async (background = false) => {
      const token = ++generation;
      if (!background) { setOpen(false); setState('loading'); }
      try {
        const db = browserAuth();
        const {data:{user},error} = await db.auth.getUser();
        if (!active || token !== generation) return;
        if (error && error.name !== 'AuthSessionMissingError') throw error;
        if (!user) { setState('guest'); return; }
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
    const refresh = () => { void load(true); };
    window.addEventListener('focus',refresh);
    return () => { active=false; ++generation; subscription.unsubscribe(); window.removeEventListener('focus',refresh); };
  },[retry]);
  const chooseSession = () => {
    setOpen(false);
    requestAnimationFrame(() => {
      const target = document.getElementById('available-sessions-heading');
      target?.focus({ preventScroll: true });
      document.getElementById('available-sessions-list')?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    });
  };
  const buttonClass = 'inline-flex min-h-11 items-center justify-center rounded-lg border border-forest px-4 py-2 text-sm font-bold text-forest focus-visible:outline focus-visible:outline-2 focus-visible:outline-forest focus-visible:outline-offset-2';
  if (typeof state === 'object') return <div className="text-center">
    {state.eligible ? <Link href="/sessions/new" className={buttonClass}>＋ 開房間</Link> : <>
      <button ref={entryButton} type="button" className={buttonClass} onClick={() => setOpen(true)}>＋ 開房間</button>
      <p className="mt-2 text-[13px] text-muted">開房進度 {state.count} / 5 場</p>
      {open && <HostingEligibilityDialog count={state.count} onClose={closeDialog} onChoose={chooseSession}/>}
    </>}
  </div>;
  if (state === 'guest') return <Link href="/login" className="text-sm text-muted underline">登入查看開房資格</Link>;
  return <div className="text-center text-sm text-muted"><p role={state === 'error' ? 'alert' : 'status'}>{state === 'loading' ? '正在確認開房資格…' : '開房資格暫時無法載入'}</p>{state === 'error' && <button type="button" onClick={() => setRetry(value => value + 1)} className="mt-1 min-h-11 text-forest underline">重新確認資格</button>}</div>;
}
