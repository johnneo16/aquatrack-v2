'use client';

import { useEffect, useRef, useState } from 'react';
import { START_TIMES, type Day } from '@/lib/setup';
import { cn } from '@/lib/utils';
import { Choice } from './choice';
import { Button } from './ui/button';

const FIELDS = [
  { name: 'name', label: 'Your name', type: 'text', autoComplete: 'name' },
  { name: 'phone', label: 'Phone', type: 'tel', autoComplete: 'tel' },
  { name: 'email', label: 'Email', type: 'email', autoComplete: 'email', wide: true },
  { name: 'address', label: 'Society name and address', type: 'text', autoComplete: 'street-address', wide: true },
];

// A demo: the form checks what is typed and confirms, but sends and saves nothing.
export function BookingForm({ days }: { days: Day[] }) {
  const [day, setDay] = useState(0);
  const [time, setTime] = useState(START_TIMES[0]);
  const [booked, setBooked] = useState(false);
  const confirmation = useRef<HTMLHeadingElement>(null);
  const when = `${days[day].weekday} ${days[day].date} at ${time}`;

  // The form has gone, so move focus to what replaced it.
  useEffect(() => {
    if (booked) confirmation.current?.focus();
  }, [booked]);

  if (booked) {
    return (
      <section className="grid justify-items-start gap-4 rounded-xl border bg-card p-5">
        <div>
          <h2 ref={confirmation} tabIndex={-1} className="text-[17px]/6 font-medium outline-none">Visit booked for {when}</h2>
          <p className="text-muted-foreground">This is a demo, so no one will visit. Your details were not sent or saved</p>
        </div>
        <Button variant="secondary" onClick={() => setBooked(false)}>Book another time</Button>
      </section>
    );
  }

  return (
    <form
      className="grid rounded-xl border bg-card lg:grid-cols-2"
      onSubmit={event => {
        event.preventDefault();
        setBooked(true);
      }}
    >
      <div className="min-w-0 border-b p-5 lg:border-r lg:border-b-0">
        <h2 className="text-[17px]/6 font-medium">Pick a time</h2>
        <p className="text-sm text-muted-foreground">The visit takes about an hour</p>
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm text-muted-foreground">Day</legend>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {days.map((d, i) => (
              <Choice key={d.date} name="day" checked={i === day} onSelect={() => setDay(i)}>
                <span className="block text-sm text-muted-foreground group-has-checked:text-inherit">{d.weekday}</span>
                {d.date}
              </Choice>
            ))}
          </div>
        </fieldset>
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm text-muted-foreground">Start time</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {START_TIMES.map(t => (
              <Choice key={t} name="time" checked={t === time} onSelect={() => setTime(t)}>{t}</Choice>
            ))}
          </div>
        </fieldset>
      </div>
      <div className="min-w-0 p-5">
        <h2 className="text-[17px]/6 font-medium">Your details</h2>
        <p className="text-sm text-muted-foreground">This is a demo. Nothing you type is sent or saved</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {FIELDS.map(({ wide, label, ...field }) => (
            <label key={field.name} className={cn('grid gap-1 text-sm text-muted-foreground', wide && 'sm:col-span-2')}>
              {label}
              <input required {...field} className="h-11 w-full rounded-lg border border-outline bg-background px-3 text-[16px] text-foreground" />
            </label>
          ))}
          <Button type="submit" className="sm:col-span-2">Book {when}</Button>
        </div>
      </div>
    </form>
  );
}
