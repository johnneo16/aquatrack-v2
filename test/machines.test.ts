import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MACHINES } from '../lib/machines';
import { createDemo, createSimulator, NODES, PIPES } from '../lib/simulator';

test('every tank has one valve, and every tank fed from the ground has one pump', () => {
  assert.equal(new Set(MACHINES.map(m => m.id)).size, MACHINES.length);
  for (const id of Object.keys(NODES)) assert.equal(MACHINES.filter(m => m.feeds === id && m.kind === 'valve').length, 1, id);
  assert.deepEqual(MACHINES.filter(m => m.kind === 'pump').map(m => m.feeds), PIPES.filter(p => p.from === 'main').map(p => p.to));
});

test('a weak pump is named, and only that machine is marked', () => {
  const sim = createSimulator({ seed: 1, randomEvents: false });
  sim.trigger('blockage', 'tower-b', { hours: 5, amount: 0.1, at: 'pump' });
  const state = sim.tick();
  assert.deepEqual(state.machines.filter(m => m.problem).map(m => m.id), ['P2']);
  assert.match(state.nodes['tower-b'].cause!, /^Pump P2 for Tower B is running weak, moving 0\.\d of 8\.4 kL\/h$/);
  // Tower C is fed through Tower B, so its shortage points at the same pump.
  assert.match(state.nodes['tower-c'].cause!, /^Pump P2 /);
  for (let m = 0; m < 5 * 60; m++) sim.tick();
  assert.equal(sim.getState().machines.some(m => m.problem), false);
});

test('a building fed by gravity has no pump to fail', () => {
  const sim = createSimulator({ seed: 1, randomEvents: false });
  assert.throws(() => sim.trigger('blockage', 'tower-c', { hours: 1, amount: 0, at: 'pump' }), /No pump feeds tower-c/);
});

test('the demo opens with the valve at Tower C stuck', () => {
  assert.deepEqual(createDemo({ seed: 1 }).getState().machines.filter(m => m.problem).map(m => m.id), ['V3']);
});
