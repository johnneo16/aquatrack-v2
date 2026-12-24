import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { GET } from '../app/api/live/route';
import { DELETE, PUT } from '../app/api/tankers/[id]/route';
import { createSite, cursorOf, getSite } from '../lib/site';
import { createSimulator } from '../lib/simulator';
import type { Snapshot } from '../lib/types';

const params = (id: string) => ({ params: Promise.resolve({ id }) });
const request = new Request('http://localhost/');

test('a cursor returns only newer readings, and a stale or broken one returns all', () => {
  const site = createSite(createSimulator({ seed: 1, randomEvents: false }), 'run-1');
  for (let i = 0; i < 20; i++) site.tick();
  const first = site.snapshot();
  assert.equal(first.readings['tower-a'].length, 4);
  for (let i = 0; i < 10; i++) site.tick();
  assert.equal(site.snapshot(cursorOf(first)).readings['tower-a'].length, 2);
  for (const cursor of ['another-run@1120', 'run-1', 'run-1@', 'run-1@x', '', null]) {
    assert.equal(site.snapshot(cursor).readings['tower-a'].length, 6, String(cursor));
  }
});

test('the live feed streams changes made by anyone, then stops when the reader leaves', async () => {
  const response = GET(new NextRequest('http://localhost/api/live'));
  assert.equal(response.headers.get('content-type'), 'text/event-stream');
  const reader = response.body!.getReader();
  const next = async () => {
    const text = new TextDecoder().decode((await reader.read()).value);
    assert.match(text, /^id: .+@\d+\ndata: \{.+\}\n\n$/);
    return JSON.parse(text.split('data: ')[1]) as Snapshot;
  };
  assert.equal((await next()).readings['tower-c'].length, 288);

  assert.equal((await PUT(request, params('tower-c'))).status, 201);
  const update = await next();
  assert.equal(update.state.tankers[0].nodeId, 'tower-c');
  assert.equal(update.readings['tower-c'].length, 0, 'history is not sent twice');
  await reader.cancel();
  getSite().tick(); // would throw if the closed stream were still subscribed
});

test('tanker errors use clear status codes', async () => {
  assert.equal((await PUT(request, params('tower-c'))).status, 409);
  assert.equal((await PUT(request, params('nowhere'))).status, 404);
  assert.equal((await PUT(request, params('constructor'))).status, 404);
  assert.equal((await DELETE(request, params('tower-c'))).status, 200);
  assert.equal((await DELETE(request, params('tower-c'))).status, 404);
});
