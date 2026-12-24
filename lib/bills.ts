import { addDays, dayOfMonth, daysInMonth, monthStart } from './dates';
import type { SiteState } from './types';

// Example prices, in rupees. Change these for a real city.
export const FIRST_SLAB = 3000; // kL a month
export const SLAB_PRICES = [15, 25];
export const TANKER_PRICE = 1500;
// A gap smaller than this is ordinary meter error.
export const QUERY_ABOVE = 100; // kL

export const cityCost = (kl: number) =>
  Math.min(kl, FIRST_SLAB) * SLAB_PRICES[0] + Math.max(0, kl - FIRST_SLAB) * SLAB_PRICES[1];

export type Bill = { month: string; billed: number; metered: number; amount: number; due: string | null };

// How far the city's figure was from the meter in recent months, latest first.
const GAPS = [360, 26, -10, 16];

export function pastBills(today: string, dailyUse: number): Bill[] {
  return GAPS.map((gap, i) => {
    const month = monthStart(today, -1 - i);
    const metered = Math.round(dailyUse * daysInMonth(month));
    const billed = metered + gap;
    return { month, billed, metered, amount: cityCost(billed), due: i === 0 ? addDays(monthStart(today, 1), 4) : null };
  });
}

export const overcharge = (bill: Bill) => cityCost(bill.billed) - cityCost(bill.metered);

export function thisMonth({ month, clock, today, dailyUse }: Pick<SiteState, 'month' | 'clock' | 'today' | 'dailyUse'>) {
  const daysLeft = daysInMonth(today) - dayOfMonth(today) + 1 - (clock % 1440) / 1440;
  const expected = month.city + daysLeft * dailyUse;
  const used = Object.values(month.used).reduce((a, b) => a + b, 0);
  const cost = cityCost(month.city);
  return {
    metered: month.city,
    cost,
    expected,
    expectedCost: cityCost(expected),
    tankerCost: month.tankers * TANKER_PRICE,
    shares: Object.entries(month.used)
      .map(([id, kl]) => ({ id, kl, cost: used ? (cost * kl) / used : 0 }))
      .sort((a, b) => b.kl - a.kl),
  };
}

export const rupees = (value: number) => `₹${Math.round(value).toLocaleString('en-IN')}`;
export const wholeKl = (value: number) => `${Math.round(value).toLocaleString('en-IN')} kL`;
