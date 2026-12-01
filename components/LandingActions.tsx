'use client';
import { useEffect, useState } from 'react';
import { browserAuth } from '@/lib/supabase/browser';
import { ButtonLink } from './ButtonLink';

export function LandingActions({ footer = false }: { footer?: boolean }) {
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    const { data: { subscription } } = browserAuth().auth.onAuthStateChange((_event, session) => setSignedIn(!!session?.user));
    return () => subscription.unsubscribe();
  }, []);
  return <>
    <ButtonLink href={signedIn === false ? '/signup' : '/sessions'} className="min-h-12 px-7 py-3 text-base">{signedIn === null ? '查看場次' : signedIn ? '預約下一場' : footer ? '免費加入雜事房' : '免費加入'}</ButtonLink>
    {!footer && <ButtonLink href={signedIn ? '/my-sessions' : '/sessions'} variant="outline" className="border-border-d bg-paper px-6 py-[.7rem] text-[.95rem]">{signedIn ? '我的場次' : '看近期場次'}</ButtonLink>}
  </>;
}
