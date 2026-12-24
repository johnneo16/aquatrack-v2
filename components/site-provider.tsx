'use client';

import { MotionConfig } from 'motion/react';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Reading, SiteState, Snapshot } from '@/lib/types';

const HISTORY_LENGTH = 288; // 24 hours, one reading every 5 minutes

type Site = {
  state: SiteState;
  readings: Record<string, Reading[]>;
  live: boolean;
  announce: (text: string) => void;
};
const SiteContext = createContext<Site | null>(null);

export function useSite() {
  const site = useContext(SiteContext);
  if (!site) throw new Error('useSite needs a SiteProvider above it');
  return site;
}

export function merge(seen: Snapshot, next: Snapshot): Snapshot {
  // A restarted server begins a new history.
  if (next.run !== seen.run) return next;
  const readings = Object.fromEntries(Object.entries(seen.readings).map(([id, rows]) => {
    const last = rows.at(-1)?.at ?? -1;
    const fresh = next.readings[id].filter(r => r.at > last);
    return [id, fresh.length ? [...rows, ...fresh].slice(-HISTORY_LENGTH) : rows];
  }));
  return { ...next, readings };
}

export function SiteProvider({ initial, children }: { initial: Snapshot; children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState(initial);
  const [live, setLive] = useState(true);
  const [message, setMessage] = useState('');
  const [cursor] = useState(`${initial.run}@${initial.state.clock}`);

  useEffect(() => {
    let source: EventSource;
    let retry: ReturnType<typeof setTimeout>;
    const open = () => {
      source = new EventSource(`/api/live?after=${encodeURIComponent(cursor)}`);
      source.onmessage = event => {
        setLive(true);
        setSnapshot(seen => merge(seen, JSON.parse(event.data)));
      };
      source.onerror = () => {
        setLive(false);
        // Browsers retry a dropped connection themselves, but give up on an error page.
        if (source.readyState === EventSource.CLOSED) retry = setTimeout(open, 3000);
      };
    };
    open();
    return () => {
      clearTimeout(retry);
      source.close();
    };
  }, [cursor]);

  // Screen readers hear about new trouble, not about every reading.
  const newest = snapshot.state.incidents[0];
  const [announced, setAnnounced] = useState(newest?.id ?? 0);
  if (newest && newest.id !== announced) {
    setAnnounced(newest.id);
    if (newest.id > announced) setMessage(`New alert. ${newest.nodeName}. ${newest.updates[0].text}`);
  }

  const announce = useCallback((text: string) => setMessage(text), []);

  return (
    <SiteContext value={{ state: snapshot.state, readings: snapshot.readings, live, announce }}>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
      <div className="sr-only" aria-live="polite">{message}</div>
    </SiteContext>
  );
}
