import { test } from 'node:test';
import assert from 'node:assert/strict';
import { type Simulator, createSimulator, createDemo, NODES, PIPES, TANKER_KL, TANKER_MINUTES, HISTORY_LENGTH, MAX_INCIDENTS } from '../lib/simulator';
import { duration } from '../lib/format';
import type { SiteState, TankerResult } from '../lib/types';

const quiet = (options: Parameters<typeof createSimulator>[0] = {}) => createSimulator({ seed: 1, randomEvents: false, ...options });
const run = (sim: Simulator, minutes: number) => {
  let state = sim.getState();
  for (let i = 0; i < minutes; i++) state = sim.tick();
  return state;
};
const incidentFor = (state: Pick<SiteState, 'incidents'>, id: string) => state.incidents.find(i => i.nodeId === id)!;

const refusal = (result: TankerResult) => (result.ok ? null : result.code);

test('every building is fed by exactly one pipe and reachable from the main supply', () => {
  const reached = new Set(['main']);
  for (let i = 0; i < PIPES.length; i++) for (const p of PIPES) if (reached.has(p.from)) reached.add(p.to);
  assert.equal(reached.size, Object.keys(NODES).length);
  assert.equal(new Set(PIPES.map(p => p.to)).size, PIPES.length);
});

test('levels change only by inflow, use and leaks, in every tank and every minute', () => {
  const sim = createSimulator({ seed: 7 });
  sim.trigger('leak', 'tower-a', { hours: 40, amount: 1.5 });
  sim.trigger('blockage', 'tower-b', { hours: 40, amount: 0.1 });
  // Two-hour windows, so real movement (several kL) dwarfs the 0.1 kL rounding.
  let start = sim.getState();
  let moved = 0;
  for (let window = 0; window < 36; window++) {
    const net: Record<string, number> = Object.fromEntries(Object.keys(NODES).map(id => [id, 0]));
    let state = start;
    for (let m = 0; m < 120; m++) {
      state = sim.tick();
      for (const [id, n] of Object.entries(state.nodes)) net[id] += (n.inflow - n.use - n.leak) / 60;
    }
    for (const id of Object.keys(NODES)) {
      const change = state.nodes[id].volume - start.nodes[id].volume;
      moved = Math.max(moved, Math.abs(change));
      assert.ok(Math.abs(change - net[id]) <= 0.13, `${id} moved ${change} but its flows say ${net[id]}`);
    }
    start = state;
  }
  assert.ok(moved > 3, 'the run must actually move water');
});

test('each pipe carries what its building and everything below it takes', () => {
  const sim = quiet();
  for (let i = 0; i < 600; i++) {
    const { nodes, pipes } = sim.tick();
    for (const p of pipes) {
      const below = pipes.filter(c => c.from === p.to).reduce((sum, c) => sum + c.flow, 0);
      assert.ok(Math.abs(p.flow - nodes[p.to].inflow - below) < 0.05, p.to);
      assert.ok(p.flow <= p.capacity + 0.01, `${p.to} over capacity`);
    }
  }
});

test('a healthy network raises no incidents over a week', () => {
  assert.equal(run(quiet(), 1440 * 7).incidents.length, 0);
});

test('a stuck valve starves its building and everything downstream, and is named as the cause', () => {
  const sim = quiet();
  sim.trigger('blockage', 'tower-f', { hours: 60, amount: 0 });
  const { nodes } = run(sim, 60 * 40);
  assert.equal(nodes['tower-f'].volume, 0);
  assert.equal(nodes.clubhouse.volume, 0, 'the Clubhouse is fed through Tower F');
  assert.ok(nodes['tower-a'].level > 70, 'Tower A has its own feed');
  assert.match(nodes['tower-f'].cause ?? '', /Valve V6 for Tower F is stuck/);
  assert.match(nodes.clubhouse.cause ?? '', /Valve V6 for Tower F is stuck/);
});

test('an empty main supply stops all flow without negative volumes', () => {
  const sim = quiet();
  sim.setVolume('main', 0);
  sim.trigger('supply_cut', 'main', { hours: 90, amount: 0 });
  const { nodes, pipes } = run(sim, 60 * 48);
  for (const n of Object.values(nodes)) assert.equal(n.volume, 0, n.name);
  for (const p of pipes) assert.equal(p.flow, 0, p.to);
});

test('the forecast matches what then happens', () => {
  const sim = quiet();
  sim.setVolume('tower-c', 12);
  sim.trigger('blockage', 'tower-c', { hours: 48, amount: 0.1 });
  const predicted = sim.tick().nodes['tower-c'].dryInMinutes!;
  assert.ok(predicted > 60);
  let actual = 0;
  while (sim.tick().nodes['tower-c'].volume > 0.05) actual += 1;
  assert.ok(Math.abs(actual - predicted) <= 12, `predicted ${predicted}, took ${actual}`);
});

test('an incident opens, worsens, runs dry and resolves, once', () => {
  const sim = quiet();
  sim.trigger('blockage', 'tower-c', { hours: 40, amount: 0 });
  const dry = run(sim, 60 * 39);
  assert.equal(dry.incidents.filter(i => i.nodeId === 'tower-c').length, 1);
  assert.deepEqual(incidentFor(dry, 'tower-c').updates.map(u => u.text.split('.')[0]).slice(1), ['Less than 6 hours of water left', 'Tank is dry']);
  assert.equal(incidentFor(dry, 'tower-c').severity, 'critical');
  assert.equal(incidentFor(dry, 'tower-c').resolvedAt, null);
  const after = run(sim, 60 * 72);
  assert.notEqual(incidentFor(after, 'tower-c').resolvedAt, null);
  assert.equal(incidentFor(after, 'tower-c').updates.at(-1)!.kind, 'resolved');
});

test('a tanker extends the forecast at once, arrives on time and adds its load', () => {
  const sim = quiet();
  sim.setVolume('tower-c', 8);
  sim.trigger('blockage', 'tower-c', { hours: 48, amount: 0 });
  const before = sim.tick().nodes['tower-c'];
  assert.equal(sim.sendTanker('tower-c').ok, true);
  const sent = sim.getState().nodes['tower-c'];
  assert.ok(sent.dryInMinutes === null || sent.dryInMinutes > before.dryInMinutes! + 60);
  assert.ok(sent.forecastWithoutTanker);
  const waiting = run(sim, TANKER_MINUTES - 1);
  assert.equal(waiting.tankers.length, 1);
  const arrived = sim.tick();
  assert.equal(arrived.tankers.length, 0);
  assert.ok(Math.abs(arrived.nodes['tower-c'].volume - waiting.nodes['tower-c'].volume - TANKER_KL) < 0.3);
  assert.ok(incidentFor(arrived, 'tower-c').updates.some(u => u.text === 'Tanker delivered 10 kL'));
});

test('an incident stops being critical once a tanker buys enough time', () => {
  const sim = quiet();
  sim.setVolume('tower-c', 8);
  sim.trigger('blockage', 'tower-c', { hours: 48, amount: 0.3 });
  assert.equal(incidentFor(sim.tick(), 'tower-c').severity, 'critical');
  sim.sendTanker('tower-c');
  const { nodes, incidents } = sim.tick();
  assert.notEqual(nodes['tower-c'].status, 'critical');
  assert.equal(incidentFor({ incidents }, 'tower-c')?.severity, 'warning');
});

test('a tanker never overfills a tank', () => {
  const sim = quiet();
  sim.setVolume('clubhouse', 18);
  sim.sendTanker('clubhouse');
  assert.ok(run(sim, TANKER_MINUTES).nodes.clubhouse.volume <= NODES.clubhouse.capacity);
});

test('tanker requests are checked, and cancelling restores the forecast', () => {
  const sim = quiet();
  sim.setVolume('tower-c', 8);
  const before = sim.tick().nodes['tower-c'].forecast;
  assert.equal(refusal(sim.sendTanker('nowhere')), 'not_found');
  assert.equal(refusal(sim.sendTanker('__proto__')), 'not_found');
  assert.equal(sim.sendTanker('tower-c').ok, true);
  assert.equal(refusal(sim.sendTanker('tower-c')), 'conflict');
  assert.equal(sim.cancelTanker('tower-c').ok, true);
  assert.equal(refusal(sim.cancelTanker('tower-c')), 'not_found');
  assert.deepEqual(sim.getState().nodes['tower-c'].forecast, before);
  assert.equal(run(sim, TANKER_MINUTES + 1).tankers.length, 0);
});

test('the same seed replays the same week', () => {
  const a = run(createSimulator({ seed: 42 }), 1440 * 3);
  const b = run(createSimulator({ seed: 42 }), 1440 * 3);
  assert.deepEqual(a, b);
});

test('history and incidents stay bounded, and no reading is ever invalid', () => {
  const sim = createSimulator({ seed: 3 });
  for (let i = 0; i < 1440 * 14; i++) {
    const { nodes, incidents } = sim.tick();
    assert.ok(incidents.length <= MAX_INCIDENTS);
    for (const n of Object.values(nodes)) {
      for (const k of ['level', 'depth', 'volume', 'inflow', 'use', 'leak'] as const) assert.ok(Number.isFinite(n[k]) && n[k] >= 0, `${n.id}.${k}`);
      assert.ok(n.level <= 100);
    }
  }
  const history = sim.getHistory()['tower-a'];
  assert.equal(history.length, HISTORY_LENGTH);
  for (let i = 1; i < history.length; i++) assert.equal(history[i].at - history[i - 1].at, 5);
  assert.equal(sim.getHistory(history.at(-2)!.at)['tower-a'].length, 1, 'only what came after');
});

test('the demo opens with a day of history and Tower C in trouble', () => {
  const sim = createDemo({ seed: 1 });
  const { nodes, incidents } = sim.getState();
  assert.equal(sim.getHistory()['tower-c'].length, HISTORY_LENGTH);
  assert.equal(nodes['tower-c'].status, 'critical');
  assert.ok(nodes['tower-c'].dryInMinutes! > 120);
  assert.equal(incidents.filter(i => i.resolvedAt === null).length, 1);
});

test('the demo keeps producing new trouble after the opening one', () => {
  const sim = createDemo({ seed: 1 });
  const seen = new Set<number>();
  for (let i = 0; i < 1440 * 7; i++) for (const incident of sim.tick().incidents) seen.add(incident.id);
  assert.ok(seen.size > 3, `only ${seen.size} incidents in a week`);
});

test('durations read naturally', () => {
  assert.equal(duration(2), 'under 5 min');
  assert.equal(duration(45), '45 min');
  assert.equal(duration(120), '2 h');
  assert.equal(duration(258), '4 h 20 min');
});
