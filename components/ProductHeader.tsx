import Link from 'next/link';
import { Logo } from './Logo';
import { AccountMenu } from './AccountMenu';

const links = [
  ['/my-sessions', '已預約場次'],
  ['/sessions', '可預約場次'],
  ['/tasks', '我的待辦清單'],
] as const;

export function ProductHeader({ active }: { active?: typeof links[number][0] }) {
  return <header className="border-b border-border bg-paper/95">
    <div className="mx-auto grid max-w-7xl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-[5%] py-3 max-[900px]:grid-cols-[minmax(0,1fr)_auto]">
      <Logo />
      <nav aria-label="主要導覽" className="flex min-w-0 items-center justify-end gap-2 text-sm max-[900px]:order-3 max-[900px]:col-span-2 max-[900px]:justify-start max-[900px]:overflow-x-auto">
        {links.map(([href, label]) => <Link key={href} href={href} aria-current={active === href ? 'page' : undefined} className={`inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-4 py-0 ${active === href ? 'bg-terracotta-lt font-bold text-terracotta' : 'text-muted hover:bg-cream hover:text-ink'}`}>{label}</Link>)}
      </nav>
      <div className="justify-self-end"><AccountMenu /></div>
    </div>
  </header>;
}
