'use client';

import { motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { drySentence, duration, isDry, percent, rankByRisk, rate, situation, tankerFor } from '@/lib/format';
import type { Tank } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Figure } from './figure';
import { JobsList } from './jobs-list';
import { LevelChart } from './level-chart';
import { PageHead } from './page-head';
import { SiteDrawing } from './site-drawing';
import { useSite } from './site-provider';
import { StatusText } from './status-text';
import { TankerButton } from './tanker-button';
import { Button } from './ui/button';
import { Card, CardHeader } from './ui/card';

const total = (tanks: Tank[], key: 'volume' | 'capacity' | 'use') => tanks.reduce((sum, t) => sum + t[key], 0);

export function Overview() {
  const { state, readings, live } = useSite();
  const [picked, setPicked] = useState<string | null>(null); // until someone picks a tank, follow the one most at risk
  const [machine, setMachine] = useState<string | null>(null);
  const tanks = Object.values(state.nodes);
  const buildings = tanks.filter(t => t.type === 'building');
  const ranked = rankByRisk(state.nodes);
  const worst = ranked[0];
  const selected = state.nodes[picked ?? worst.id];
  const pickTank = (id: string) => {
    setMachine(null);
    setPicked(id);
  };
  // The chart follows the tank this machine fills.
  const pickMachine = (id: string) => {
    setMachine(id);
    setPicked(state.machines.find(m => m.id === id)!.feeds);
  };
  const calm = worst.dryInMinutes === null;
  const { rate: city, normal, open } = state.citySupply;

  return (
    <>
      <PageHead
        title={calm ? 'Every tank has enough for the next 24 hours' : drySentence(worst)}
        note={calm && !tankerFor(worst, state) ? `${worst.name} is the lowest, ${percent(worst.level)} full` : situation(worst, state)}
        action={<TankerButton key={worst.id} tank={worst} />}
      />
      <div className={cn(!live && 'opacity-50')}>
        <section aria-label="Site drawing" className="overflow-hidden rounded-xl border bg-card">
          <dl className="grid grid-cols-2 gap-px border-b bg-border lg:grid-cols-4">
            <Figure label="Stored" value={`${Math.round(total(tanks, 'volume'))} kL`} note={`of ${total(tanks, 'capacity')} kL`} />
            <Figure label="Use now" value={rate(total(buildings, 'use'))} note={`across ${buildings.length} buildings`} />
            <Figure label="City supply" value={rate(city)} note={open < 1 ? <Link href="/supply" className="underline underline-offset-3 hover:text-foreground">Reduced, ask for more</Link> : `normally ${normal} kL/h`} />
            <Figure label="Dry within 12 h" value={String(tanks.filter(t => t.status !== 'normal').length)} note={`of ${tanks.length} tanks`} />
          </dl>
          <div className="relative">
            <SiteDrawing state={state} selected={selected.id} onSelect={pickTank} machine={machine} onMachine={pickMachine} />
          </div>
          <JobsList state={state} machine={machine} onMachine={pickMachine} tank={selected.id} onTank={pickTank} />
        </section>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <Card className="flex flex-col">
            <CardHeader
              title={selected.name}
              note={`Past 6 hours and the next 12${selected.forecastWithoutTanker ? ', dotted without the tanker' : ''}`}
              action={<Button asChild variant="link" size="inline"><Link href={`/tanks/${selected.id}`}>Open tank</Link></Button>}
            />
            <LevelChart tank={selected} readings={readings[selected.id]} state={state} />
          </Card>
          <Card>
            <CardHeader title="Runs dry first" note="At the expected use for each hour" />
            <div className="-mx-2">
              {ranked.map(tank => (
                <motion.button
                  layout="position"
                  transition={{ type: 'spring', duration: 0.35, bounce: 0 }}
                  key={tank.id}
                  type="button"
                  aria-pressed={tank.id === selected.id}
                  onClick={() => pickTank(tank.id)}
                  className="grid w-full grid-cols-[1fr_auto] gap-x-3 rounded-lg px-2 py-1.5 text-left hover:bg-muted aria-pressed:bg-muted"
                >
                  <span>{tank.name}</span>
                  <StatusText status={tank.status}>
                    {isDry(tank) ? 'Dry' : tank.dryInMinutes === null ? 'Over 24 h' : duration(tank.dryInMinutes)}
                  </StatusText>
                  <span className="text-sm/[18px] text-faint">{percent(tank.level)} full</span>
                </motion.button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
