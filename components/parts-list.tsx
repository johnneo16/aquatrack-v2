'use client';

import { Minus, Plus } from 'lucide-react';
import { useState } from 'react';
import { partsFor } from '@/lib/setup';
import { InstallDrawing } from './install-drawing';

const MAX = 40;
const step = 'grid size-10 place-items-center rounded-md bg-card disabled:opacity-50';

export function PartsList() {
  const [buildings, setBuildings] = useState(7);
  return (
    <section className="mt-4 overflow-hidden rounded-xl border bg-card">
      <header className="flex flex-col items-start justify-between gap-4 border-b p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-[17px]/6 font-medium">What gets installed</h2>
          <p className="text-sm text-muted-foreground">Counted for one main tank and the buildings it feeds. Your pumps and valves stay as they are</p>
        </div>
        <div className="flex items-center rounded-lg bg-muted p-0.5">
          <button type="button" aria-label="One building fewer" disabled={buildings === 1} onClick={() => setBuildings(n => n - 1)} className={step}>
            <Minus size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
          <output className="min-w-28 text-center">{buildings} {buildings === 1 ? 'building' : 'buildings'}</output>
          <button type="button" aria-label="One building more" disabled={buildings === MAX} onClick={() => setBuildings(n => n + 1)} className={step}>
            <Plus size={18} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </header>
      <div className="grid lg:grid-cols-[minmax(300px,5fr)_minmax(0,7fr)]">
        <InstallDrawing />
        <ol>
          {partsFor(buildings).map((part, i) => (
            <li key={part.name} className="grid grid-cols-[24px_minmax(0,1fr)_auto] gap-x-3 border-b px-5 py-4 last:border-b-0">
              <span className="grid size-6 place-items-center rounded-full border border-outline text-[13px]">{i + 1}</span>
              <h3>{part.name}</h3>
              <span className="text-[20px]/6 font-medium"><span className="sr-only">Quantity </span>{part.quantity}</span>
              <p className="col-span-2 col-start-2 text-sm text-muted-foreground">{part.spec}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
