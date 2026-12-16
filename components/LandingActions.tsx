import { ButtonLink } from './ButtonLink';
export function LandingActions({ footer = false }: { footer?: boolean }) {
  return <>
    <ButtonLink href="/sessions" className="min-h-12 px-7 py-3 text-base">{footer ? '找一場試試 ↗' : '查看可預約場次 ↗'}</ButtonLink>
    {!footer && <ButtonLink href="/my-sessions" variant="outline" className="min-h-12 border-border-d bg-paper px-6 py-3 text-base">我的場次</ButtonLink>}
  </>;
}
