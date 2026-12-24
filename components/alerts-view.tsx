'use client';

import * as Collapsible from '@radix-ui/react-collapsible';
import { ChevronDown } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { clockTime, drySentence, duration } from '@/lib/format';
import type { Incident, Update } from '@/lib/types';
import { cn } from '@/lib/utils';
import { PageHead } from './page-head';
import { useSite } from './site-provider';
import { TankerButton } from './tanker-button';
import { Button } from './ui/button';
import { Segmented } from './ui/segmented';

type Filter = 'open' | 'resolved' | 'all';
const rank = (i: Incident) => (i.resolvedAt !== null ? 2 : i.severity === 'critical' ? 0 : 1);

export function AlertsView() {
  const { state, live } = useSite();
  const [filter, setFilter] = useState<Filter>('open');
  const open = state.incidents.filter(i => i.resolvedAt === null);
  const shown = state.incidents
    .filter(i => filter === 'all' || (filter === 'open') === (i.resolvedAt === null))
    .sort((a, b) => rank(a) - rank(b) || b.openedAt - a.openedAt);

  return (
    <>
      <PageHead
        title={open.length ? `${open.length} ${open.length === 1 ? 'tank needs' : 'tanks need'} attention` : 'No tank needs attention'}
        note="An alert opens when a tank is forecast to run dry within 12 hours and closes once it recovers"
        action={
          <Segmented
            label="Show"
            value={filter}
            onChange={setFilter}
            options={[{ value: 'open', label: 'Open' }, { value: 'resolved', label: 'Resolved' }, { value: 'all', label: 'All' }]}
          />
        }
      />
      <div className={cn('relative grid gap-4', !live && 'opacity-50')}>
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map(incident => (
            <motion.article
              key={incident.id}
              layout="position"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ type: 'spring', duration: 0.3, bounce: 0 }}
              className="rounded-xl border bg-card p-5"
            >
              <IncidentCard incident={incident} />
            </motion.article>
          ))}
        </AnimatePresence>
        {shown.length === 0 && (
          <p className="rounded-xl border px-5 py-12 text-center text-muted-foreground">
            {filter === 'open' ? 'All tanks have at least 12 hours of water' : filter === 'resolved' ? 'Nothing has been resolved yet' : 'There have been no alerts yet'}
          </p>
        )}
      </div>
    </>
  );
}

const dot: Record<Update['kind'], string> = {
  warning: 'bg-warning', critical: 'bg-destructive', delivered: 'bg-water', tanker: 'bg-faint', cancelled: 'bg-faint', resolved: 'bg-faint',
};

// Adapted from "Incident Status Timeline" by cnippet on 21st.dev.
function IncidentCard({ incident }: { incident: Incident }) {
  const { state } = useSite();
  const tank = state.nodes[incident.nodeId];
  const resolved = incident.resolvedAt !== null;
  const age = duration((incident.resolvedAt ?? state.clock) - incident.openedAt);

  return (
    <Collapsible.Root defaultOpen={!resolved}>
      <div className="grid grid-cols-[8px_minmax(0,1fr)] gap-x-3 gap-y-3 md:grid-cols-[8px_minmax(0,1fr)_auto]">
        <span className={cn('mt-2 size-2 rounded-full', dot[resolved ? 'resolved' : incident.severity])} />
        <div>
          <h2 className="text-[17px]/6 font-medium">{resolved ? `${incident.nodeName} recovered` : drySentence(tank)}</h2>
          <p className="text-muted-foreground">
            {resolved
              ? `Open for ${age}, and ${incident.ranDry ? 'ran dry' : 'never ran dry'}`
              : `${incident.severity === 'critical' ? 'Critical' : 'Warning'}, open for ${age}${tank.cause ? `. ${tank.cause}` : ''}`}
          </p>
        </div>
        <div className="col-start-2 flex flex-wrap items-center gap-x-4 gap-y-2 md:col-start-3">
          {!resolved && <TankerButton tank={tank} />}
          <Button asChild variant="link" size="inline"><Link href={`/tanks/${tank.id}`}>Open tank</Link></Button>
        </div>
      </div>
      <Collapsible.Trigger className="group mt-2 ml-5 flex items-center gap-1 py-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronDown size={18} strokeWidth={1.5} aria-hidden="true" className="-rotate-90 transition-transform duration-200 group-data-[state=open]:rotate-0" />
        {incident.updates.length} {incident.updates.length === 1 ? 'update' : 'updates'}
      </Collapsible.Trigger>
      <Collapsible.Content>
        <ol className="mt-2 ml-5">
          {incident.updates.map((update, i) => (
            <li key={i} className="group/update relative grid grid-cols-[48px_minmax(0,1fr)] gap-3 pb-4 pl-5 last:pb-0">
              <span className={cn('absolute top-[7px] left-0 size-[7px] rounded-full', dot[update.kind])} />
              <span className="absolute top-[18px] -bottom-[3px] left-[3px] w-px bg-border group-last/update:hidden" />
              <time className="text-faint">{clockTime(update.at)}</time>
              <span>{update.text}</span>
            </li>
          ))}
        </ol>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}
