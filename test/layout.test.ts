import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME, isMoved, MAX_X, MIN_X, parseLayout, spaced, swapped } from '../lib/layout';

const gaps = (layout: Record<string, number>) => {
  const xs = Object.values(layout).sort((a, b) => a - b);
  return xs.slice(1).map((x, i) => x - xs[i]);
};

test('buildings never overlap or leave the site, wherever one is dropped', () => {
  for (const id of Object.keys(HOME)) {
    for (let x = MIN_X; x <= MAX_X; x += 7) {
      const layout = spaced({ ...HOME, [id]: x });
      assert.ok(Math.min(...gaps(layout)) >= 104, `${id} at ${x}`);
      assert.ok(Math.min(...Object.values(layout)) >= MIN_X && Math.max(...Object.values(layout)) <= MAX_X);
    }
  }
});

test('the starting layout is left alone', () => {
  assert.deepEqual(spaced(HOME), HOME);
  assert.equal(isMoved(HOME), false);
});

test('swapping trades places with a neighbour and stops at the ends', () => {
  const layout = swapped(HOME, 'tower-a', 1);
  assert.equal(layout['tower-a'], HOME['tower-b']);
  assert.equal(layout['tower-b'], HOME['tower-a']);
  assert.equal(swapped(HOME, 'tower-a', -1), HOME);
});

test('a broken saved layout falls back to the starting one', () => {
  for (const saved of [null, '', '{', 'null', '[]', '{"tower-a":"x"}']) assert.deepEqual(parseLayout(saved), HOME, String(saved));
});
