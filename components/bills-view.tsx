'use client';

import { useState } from 'react';
import { type Bill, FIRST_SLAB, overcharge, pastBills, QUERY_ABOVE, rupees, SLAB_PRICES, TANKER_PRICE, thisMonth, wholeKl } from '@/lib/bills';
import { dayAndMonth, dayOfMonth, monthName } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { Figure } from './figure';
import { PageHead } from './page-head';
import { useSite } from './site-provider';
import { Button } from './ui/button';
import { Card, CardHeader } from './ui/card';

export function BillsView() {
  const { state, live } = useSite();
  const [showLetter, setShowLetter] = useState(false);
  const month = thisMonth(state);
  const bills = pastBills(state.today, state.dailyUse);
  const latest = bills[0];
  const gap = latest.billed - latest.metered;
  const wrong = gap > QUERY_ABOVE;
  const name = monthName(state.today);

  return (
    <>
      <PageHead
        title={wrong ? `${monthName(latest.month)} bill is ${wholeKl(gap)} above your meter` : `${monthName(latest.month)} bill matches your meter`}
        note={wrong ? `That is ${rupees(overcharge(latest))} to raise with the city before the bill is due on ${dayAndMonth(latest.due!)}` : `${rupees(latest.amount)} is due on ${dayAndMonth(latest.due!)}`}
        action={wrong && <Button aria-expanded={showLetter} onClick={() => setShowLetter(!showLetter)}>{showLetter ? 'Close the letter' : 'Write a query letter'}</Button>}
      />
      {showLetter && <Letter bill={latest} />}
      <div className={cn(!live && 'opacity-50')}>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
          <Figure label={`${name} so far`} value={rupees(month.cost)} note={`${wholeKl(month.metered)} by ${dayAndMonth(state.today)}`} />
          <Figure label={`Expected for ${name}`} value={rupees(month.expectedCost)} note={wholeKl(month.expected)} />
          <Figure label="Tankers this month" value={rupees(month.tankerCost)} note={`${state.month.tankers} ${state.month.tankers === 1 ? 'delivery' : 'deliveries'}`} />
          <Figure label="Due" value={rupees(latest.amount)} note={`${monthName(latest.month)}, by ${dayAndMonth(latest.due!)}`} />
        </dl>
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <Card>
            <CardHeader title="City bills" note="What the city billed against what valve V0 measured" />
            <div className="overflow-x-auto">
              <table className="w-full text-right whitespace-nowrap [&_td]:border-t [&_td]:py-2.5 [&_td]:pl-4 [&_th]:py-2 [&_th]:font-normal [&_th:first-child]:text-left [&_th:not(:first-child)]:pl-4">
                <thead className="text-sm text-faint">
                  <tr>{['Month', 'Billed', 'Metered', 'Difference', 'Amount', 'Status'].map(h => <th key={h} scope="col">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {bills.map(b => {
                    const difference = b.billed - b.metered;
                    return (
                      <tr key={b.month}>
                        <th scope="row" className="border-t">{monthName(b.month)}</th>
                        <td>{wholeKl(b.billed)}</td>
                        <td>{wholeKl(b.metered)}</td>
                        <td className={difference > QUERY_ABOVE ? 'text-destructive' : 'text-muted-foreground'}>{difference > 0 ? '+' : '−'}{wholeKl(Math.abs(difference))}</td>
                        <td>{rupees(b.amount)}</td>
                        <td className={b.due ? 'text-warning' : 'text-faint'}>{b.due ? `Due ${dayAndMonth(b.due)}` : 'Paid'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <CardHeader title="Share by building" note={`${name} so far, split by water used`} />
            <ul>
              {month.shares.map(share => (
                <li key={share.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 border-t py-3">
                  <span>{state.nodes[share.id].name}</span>
                  <span>{rupees(share.cost)}</span>
                  <span className="col-span-2 h-1 overflow-hidden rounded-full bg-muted">
                    <span className="block h-full origin-left bg-water" style={{ transform: `scaleX(${month.shares[0].kl ? share.kl / month.shares[0].kl : 0})` }} />
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <p className="mt-4 text-sm text-faint">
          Demo figures at example prices: ₹{SLAB_PRICES[0]} per kL for the first {wholeKl(FIRST_SLAB)} a month, then ₹{SLAB_PRICES[1]}, and {rupees(TANKER_PRICE)} a tanker.
          {dayOfMonth(state.today) > 1 && ' Days before the demo started count as average days'}
        </p>
      </div>
    </>
  );
}

function Letter({ bill }: { bill: Bill }) {
  const month = monthName(bill.month);
  const [text, setText] = useState(`To the ward water office

Our ${month} bill is for ${wholeKl(bill.billed)}. Our own meter at the city connection measured ${wholeKl(bill.metered)} in the same month, which is ${wholeKl(bill.billed - bill.metered)} less.

At the current rates the difference comes to ${rupees(overcharge(bill))}. Please check the reading and send a corrected bill before the due date of ${dayAndMonth(bill.due!)}. We can share our daily readings.

[Your name]
[Society name and consumer number]`);
  const [copied, setCopied] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied('Copied');
    } catch {
      setCopied('Your browser blocked copying. Select the text and copy it yourself');
    }
  }

  return (
    <Card className="mb-4">
      <CardHeader title="Query letter" note="Edit it, then copy it into an email. Nothing is sent from here" />
      <textarea
        aria-label="Query letter"
        value={text}
        onChange={event => {
          setText(event.target.value);
          setCopied('');
        }}
        rows={11}
        className="w-full resize-y rounded-lg border border-outline bg-background px-3 py-2.5 text-[16px]/6"
      />
      <div className="mt-3 flex flex-wrap items-center gap-4">
        <Button variant="secondary" onClick={copy}>Copy the letter</Button>
        <p role="status" className="text-sm text-muted-foreground">{copied}</p>
      </div>
    </Card>
  );
}
