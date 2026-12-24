'use client';

import { useState } from 'react';
import { dayAndMonth } from '@/lib/dates';
import { clockTime, rate } from '@/lib/format';
import { REQUEST_SIZES } from '@/lib/requests';
import type { ExtraRequest, SiteState } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Choice } from './choice';
import { CityChart } from './city-chart';
import { PageHead } from './page-head';
import { useSite } from './site-provider';
import { Button } from './ui/button';
import { Card, CardHeader } from './ui/card';

export function SupplyView() {
  const { state, readings, live } = useSite();
  const [showCall, setShowCall] = useState(false);
  const { rate: now, normal, open, lastsHours } = state.citySupply;
  const cut = open < 1;

  return (
    <>
      <PageHead
        title={cut ? `City supply is cut to ${rate(normal * open)}` : 'City supply is normal'}
        note={cut ? `Normal is ${rate(normal)}. ${lastsHours ? `The main supply lasts about ${lastsHours} hours like this` : 'It still covers what the site uses'}` : `${rate(now)} coming in now, up to ${rate(normal)} when the tanks need it`}
        action={
          <div className="flex flex-col gap-2 md:items-end">
            <Button variant="secondary" aria-expanded={showCall} onClick={() => setShowCall(!showCall)}>Call the ward office</Button>
            {showCall && <p role="status" className="max-w-72 text-sm text-muted-foreground md:text-right">This is a demo, so there is no one to call. On a real site, this button dials your ward office</p>}
          </div>
        }
      />
      <div className={cn(!live && 'opacity-50')}>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
          <Card className="flex flex-col">
            <CardHeader title="Water from the city" note="Past 24 hours in kL/h, measured at valve V0" />
            <CityChart readings={readings.main} state={state} />
          </Card>
          <AskCard state={state} live={live} />
        </div>
        <Card className="mt-4">
          <CardHeader title="Requests" note="What was asked for, and how long the city took" />
          <div className="grid gap-x-8 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
            {state.requests.map(r => <RequestLog key={r.id} request={r} />)}
          </div>
        </Card>
      </div>
    </>
  );
}

function reason({ citySupply: { normal, open, since, lastsHours }, dailyUse, nodes }: SiteState) {
  const buildings = Object.values(nodes).filter(t => t.type === 'building').length;
  const use = `Our ${buildings} buildings use about ${dailyUse} kL a day`;
  if (since === null) return `${use}, and we need more than the normal supply.`;
  return `Supply to our site was cut from ${normal.toFixed(1)} to ${rate(normal * open)} at ${clockTime(since)}. ${use}${lastsHours ? `, and storage runs out in about ${lastsHours} hours` : ''}.`;
}

function AskCard({ state, live }: { state: SiteState; live: boolean }) {
  const { announce } = useSite();
  const [amount, setAmount] = useState(40);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const waiting = state.requests.some(r => r.closedAt === null);

  async function send() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      if (response.ok) announce(`Asked the city for ${amount} kL`);
      else setError((await response.json()).error);
    } catch {
      setError('The site could not be reached, so nothing was sent. Try again');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title="Ask for extra water" note="A simulated ward office answers in about an hour" />
      <fieldset>
        <legend className="mb-2 text-sm text-muted-foreground">How much</legend>
        <div className="grid grid-cols-3 gap-2">
          {REQUEST_SIZES.map(size => (
            <Choice key={size} name="amount" checked={size === amount} onSelect={() => setAmount(size)}>{size} kL</Choice>
          ))}
        </div>
      </fieldset>
      <h3 className="mt-5 mb-2 text-sm text-muted-foreground">What the city is told</h3>
      <p className="rounded-lg bg-muted px-3 py-2.5">{reason(state)}</p>
      <Button className="mt-5 w-full" disabled={busy || waiting || !live} onClick={send}>
        {waiting ? 'Waiting for the last request' : `Ask the city for ${amount} kL`}
      </Button>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </Card>
  );
}

function RequestLog({ request }: { request: ExtraRequest }) {
  const { amount, received, date, updates, startsAt, closedAt } = request;
  const arriving = startsAt !== null && closedAt === null;
  return (
    <article>
      <h3>{amount} kL, {dayAndMonth(date)}</h3>
      <ol className="mt-3">
        {updates.map((update, i) => (
          <li key={i} className="group relative grid grid-cols-[48px_minmax(0,1fr)] gap-3 pb-4 pl-5 last:pb-0">
            <span className={cn('absolute top-[7px] left-0 size-[7px] rounded-full bg-faint', closedAt !== null && i === updates.length - 1 && 'bg-water')} />
            <span className="absolute top-[18px] -bottom-[3px] left-[3px] w-px bg-border group-last:hidden" />
            <time className="text-faint">{clockTime(update.at)}</time>
            <span>{update.text}</span>
          </li>
        ))}
      </ol>
      {arriving && <p className="mt-2 pl-5 text-sm text-muted-foreground">{received.toFixed(1)} of {amount} kL so far</p>}
    </article>
  );
}
