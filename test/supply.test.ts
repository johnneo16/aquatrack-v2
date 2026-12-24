import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../app/api/requests/route';
import { cityCost, overcharge, pastBills, thisMonth } from '../lib/bills';
import { addDays, daysInMonth, monthStart } from '../lib/dates';
import { createDemo, createSimulator, type Simulator } from '../lib/simulator';

const quiet = (today = '2026-12-24') => createSimulator({ seed: 1, randomEvents: false, startMinutes: 0, today });
const run = (sim: Simulator, minutes: number) => {
  for (let i = 0; i < minutes; i++) sim.tick();
  return sim.getState();
};
const near = (a: number, b: number, by: number) => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);

test('an accepted request brings exactly the water asked for, on top of the normal supply', () => {
  const [asked, plain] = [quiet(), quiet()];
  for (const sim of [asked, plain]) {
    sim.trigger('supply_cut', 'main', { hours: 40, amount: 0.3 });
    sim.setVolume('main', 150);
  }
  assert.equal(asked.requestExtra(40).ok, true);
  assert.equal(run(asked, 119).requests[0].received, 0);
  const state = run(asked, 6 * 60);
  const other = run(plain, 119 + 6 * 60);
  const [request] = state.requests;
  assert.equal(request.received, 40);
  assert.equal(request.updates.at(-1)!.text, '40 kL received, measured at V0');
  near(state.nodes.main.volume - other.nodes.main.volume, 40, 0.2);
  near(state.month.city - other.month.city, 40, 0.2);
});

test('the forecast counts extra water once the city accepts', () => {
  const sim = quiet();
  sim.trigger('supply_cut', 'main', { hours: 60, amount: 0 });
  sim.setVolume('main', 120);
  sim.requestExtra(60);
  const before = run(sim, 59).nodes.main.dryInMinutes!;
  const after = run(sim, 1).nodes.main.dryInMinutes!;
  assert.ok(after > before + 120, `${before} to ${after}`);
});

test('a request the full tank cannot take closes short and says so', () => {
  const sim = quiet();
  sim.setVolume('main', 320);
  sim.requestExtra(60);
  const [request] = run(sim, 15 * 60).requests;
  assert.notEqual(request.closedAt, null);
  assert.match(request.updates.at(-1)!.text, /^\d+ of 60 kL received/);
});

test('one request at a time, and only the sizes on offer', async () => {
  const post = (body: string) => POST(new Request('http://localhost/api/requests', { method: 'POST', body }));
  for (const bad of ['', '{}', 'null', '{"amount":"40"}', '{"amount":-5}', '{"amount":41}']) assert.equal((await post(bad)).status, 400, bad);
  assert.equal((await post('{"amount":40}')).status, 201);
  assert.equal((await post('{"amount":20}')).status, 409);
});

test('the month is metered from the flows, and starts again on the first', () => {
  const sim = quiet('2026-12-31');
  const state = run(sim, 1439);
  const used = Object.values(state.month.used).reduce((a, b) => a + b, 0);
  near(used, state.dailyUse, 1);
  const next = run(sim, 2);
  assert.equal(next.today, '2027-01-01');
  assert.ok(next.month.city < 1);
});

test('the demo month looks the same as the simulated days it stands in for', () => {
  const state = createDemo({ seed: 1, today: '2026-12-24' }).getState();
  assert.equal(state.today, '2026-12-24');
  // Within half a day's use: the tanks also fill up during the first day.
  near(state.month.city, 314 * 23.76, 157);
  near(thisMonth(state).expected, 314 * 31, 157);
  near(thisMonth(state).shares.reduce((sum, s) => sum + s.cost, 0), thisMonth(state).cost, 0.01);
  assert.equal(createDemo({ seed: 1, today: '2026-12-01' }).getState().month.tankers, 0);
});

test('bills are priced by slab and compared with the meter', () => {
  assert.equal(cityCost(3000), 45000);
  assert.equal(cityCost(3010), 45250);
  const [latest, before] = pastBills('2026-12-24', 314);
  assert.deepEqual([latest.month, latest.metered, latest.billed, latest.due], ['2026-11-01', 9420, 9780, '2027-01-05']);
  assert.equal(overcharge(latest), 9000);
  assert.equal(before.due, null);
});

test('dates cross months and years', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(monthStart('2027-01-15', -1), '2026-12-01');
  assert.equal(daysInMonth('2028-02-10'), 29);
});
