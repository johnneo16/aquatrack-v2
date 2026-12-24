import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextWeekdays, partsFor } from '../lib/setup';

test('visits are offered on weekdays only, starting tomorrow', () => {
  const days = nextWeekdays(new Date(2026, 11, 24), 4); // a Thursday
  assert.deepEqual(days.map(d => `${d.weekday} ${d.date}`), ['Fri 25 Dec', 'Mon 28 Dec', 'Tue 29 Dec', 'Wed 30 Dec']);
});

test('every tank gets a sensor, a meter and a box, and the site one gateway', () => {
  assert.deepEqual(partsFor(7).map(p => p.quantity), [8, 8, 8, 1]);
  assert.deepEqual(partsFor(1).map(p => p.quantity), [2, 2, 2, 1]);
});
