'use client';

import { Bell, Building2, CalendarDays, Landmark, ReceiptIndianRupee, Waves } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { percent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { StatusText } from './status-text';
import { useSite } from './site-provider';

const PAGES = [
  { href: '/', label: 'Overview', Icon: Building2 },
  { href: '/tanks', label: 'Tanks', Icon: Waves },
  { href: '/alerts', label: 'Alerts', Icon: Bell },
  { href: '/supply', label: 'City supply', Icon: Landmark },
  { href: '/bills', label: 'Bills', Icon: ReceiptIndianRupee },
  { href: '/setup', label: 'Set up', Icon: CalendarDays },
];

const row = 'flex h-11 items-center gap-2 rounded-lg px-2 text-muted-foreground transition-colors duration-150 not-aria-[current]:hover:bg-muted aria-[current]:bg-card aria-[current]:text-foreground aria-[current]:ring-1 aria-[current]:ring-border md:h-9';

export function Sidebar() {
  const { state } = useSite();
  const path = usePathname();
  const open = state.incidents.filter(i => i.resolvedAt === null).length;

  return (
    <aside className="border-b bg-sidebar px-4 py-3 md:sticky md:top-0 md:h-dvh md:overflow-auto md:border-r md:border-b-0 md:px-3 md:py-5">
      <Link href="/" className="mb-3 flex w-fit items-center gap-2 text-[17px] font-semibold md:mb-6 md:px-2">
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 3v14h14V3" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M5 9h10v6H5z" className="fill-water" />
        </svg>
        AquaTrack
      </Link>
      <nav aria-label="Pages" className="grid grid-cols-3 gap-1 md:grid-cols-1 md:gap-0.5">
        {PAGES.map(({ href, label, Icon }) => {
          const current = href === '/' ? path === '/' : path.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={current ? 'page' : undefined} className={cn(row, 'justify-center md:justify-start')}>
              <Icon size={18} strokeWidth={1.5} aria-hidden="true" className="hidden sm:block" />
              {label}
              {href === '/alerts' && open > 0 && <span className="text-faint md:ml-auto">{open}<span className="sr-only"> open</span></span>}
            </Link>
          );
        })}
      </nav>
      <nav aria-labelledby="levels" className="hidden pt-6 md:block">
        <h2 id="levels" className="px-2 pb-2 text-sm text-faint">Tank level</h2>
        <div className="grid gap-0.5">
          {Object.values(state.nodes).map(tank => (
            <Link key={tank.id} href={`/tanks/${tank.id}`} aria-current={path === `/tanks/${tank.id}` ? 'page' : undefined} className={cn(row, 'justify-between')}>
              {tank.name}
              <StatusText status={tank.status} className="text-faint">{percent(tank.level)}</StatusText>
            </Link>
          ))}
        </div>
      </nav>
    </aside>
  );
}
