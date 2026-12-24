'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { clockTime, drySentence, kl, percent, rate, situation } from '@/lib/format';
import { machineName } from '@/lib/machines';
import { cn } from '@/lib/utils';
import { LevelChart } from './level-chart';
import { PageHead } from './page-head';
import { useSite } from './site-provider';
import { TankGauge } from './tank-gauge';
import { TankerButton } from './tanker-button';
import { Card, CardHeader } from './ui/card';
import { Segmented } from './ui/segmented';

export function TankView({ id }: { id: string }) {
  const { state, readings, live } = useSite();
  const router = useRouter();
  const [back, setBack] = useState<'6' | '12' | '24'>('6');
  const tank = state.nodes[id];
  const main = tank.type === 'supply';

  const through = (feeds: string) => state.machines.filter(m => m.feeds === feeds).map(machineName).join(' and ');

  const hourly = readings[id].filter(r => r.at % 60 === 0 && r.at < state.clock).slice(-12).reverse();
  const rows = [{ ...tank, time: 'Now' }, ...hourly.map(r => ({ ...r, time: clockTime(r.at) }))];

  return (
    <>
      <PageHead title={drySentence(tank)} note={situation(tank, state)} action={<TankerButton tank={tank} />} />

      <label className="mb-4 flex items-center gap-3 text-muted-foreground md:hidden">
        Tank
        <select
          value={id}
          onChange={event => router.push(`/tanks/${event.target.value}`)}
          className="h-11 flex-1 rounded-lg border bg-card px-3 text-[16px] text-foreground"
        >
          {Object.values(state.nodes).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </label>

      <div className={cn(!live && 'opacity-50')}>
        <section aria-label="Level and forecast" className="grid rounded-xl border bg-card md:grid-cols-[220px_minmax(0,1fr)]">
          <div className="grid place-items-center border-b p-5 md:border-r md:border-b-0">
            <TankGauge tank={tank} />
          </div>
          <div className="flex min-w-0 flex-col p-5">
            <CardHeader
              title="Level"
              note={`Past ${back} hours and the next 12${tank.forecastWithoutTanker ? ', dotted without the tanker' : ''}`}
              action={
                <Segmented
                  label="Hours of history"
                  value={back}
                  onChange={setBack}
                  options={[{ value: '6', label: '6 h' }, { value: '12', label: '12 h' }, { value: '24', label: '24 h' }]}
                />
              }
            />
            <LevelChart tank={tank} readings={readings[id]} state={state} back={Number(back)} />
          </div>
        </section>

        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <Card>
            <CardHeader title="Readings" note="On the hour, newest first" />
            <div className="overflow-x-auto">
              <table className="w-full text-right whitespace-nowrap [&_td]:border-t [&_td]:py-2 [&_td]:pl-4 [&_th]:py-2 [&_th]:font-normal [&_th:first-child]:text-left [&_th:not(:first-child)]:pl-4">
                <thead className="text-sm text-faint">
                  <tr>{['Time', 'Level', 'Volume', 'In', main ? 'Out' : 'Use'].map(h => <th key={h} scope="col">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.time}>
                      <th scope="row" className="border-t">{r.time}</th>
                      <td>{percent(r.level)}</td>
                      <td>{kl(r.volume)}</td>
                      <td>{rate(r.inflow)}</td>
                      <td>{rate(r.use)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Pipes" note="Flow now, of what each can carry" />
            <ul>
              {main && <PipeRow name="From the city" through={through('main')} flow={state.citySupply.rate} capacity={state.machines.find(m => m.id === 'V0')!.capacity} open={state.citySupply.open} />}
              {state.pipes.filter(p => p.to === id).map(p => <PipeRow key={p.from} name={`From ${state.nodes[p.from].name}`} through={through(p.to)} {...p} />)}
              {state.pipes.filter(p => p.from === id).map(p => <PipeRow key={p.to} name={`To ${state.nodes[p.to].name}`} through={through(p.to)} {...p} />)}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}

function PipeRow({ name, through, flow, capacity, open }: { name: string; through: string; flow: number; capacity: number; open: number }) {
  return (
    <li className="grid grid-cols-[1fr_auto] gap-x-3 border-t py-3">
      <span>{name}</span>
      <span className={cn(open < 1 && 'text-destructive')}>{flow.toFixed(1)} of {rate(capacity)}</span>
      <span className="col-span-2 text-sm text-muted-foreground">Through {through}</span>
      <span className="col-span-2 mt-2 h-1 overflow-hidden rounded-full bg-muted">
        <span className="block h-full origin-left bg-water" style={{ transform: `scaleX(${Math.min(1, flow / capacity)})` }} />
      </span>
    </li>
  );
}
