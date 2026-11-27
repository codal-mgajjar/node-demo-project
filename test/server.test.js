import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app.js';

let server;
let base;

before(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'jotter-http-'));
  server = createApp({ file: join(dir, 'notes.json'), log: () => {} });
  server.listen(0); // random free port
  await once(server, 'listening');
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.closeAllConnections();
  server.close();
});

const post = (path, body) =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

test('GET /health', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).ok, true);
});

test('full CRUD flow', async () => {
  let res = await post('/notes', { text: 'from test', tags: ['t'] });
  assert.equal(res.status, 201);
  const note = await res.json();

  res = await fetch(`${base}/notes?tag=t`);
  assert.equal((await res.json()).length, 1);

  res = await fetch(`${base}/notes/${note.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ done: true }),
  });
  assert.equal((await res.json()).done, true);

  res = await fetch(`${base}/notes/${note.id}`, { method: 'DELETE' });
  assert.equal(res.status, 204);

  res = await fetch(`${base}/notes/${note.id}`);
  assert.equal(res.status, 404);
});

test('bad input gives 400', async () => {
  assert.equal((await post('/notes', '{oops')).status, 400);
  assert.equal((await post('/notes', { text: '' })).status, 400);
  assert.equal((await post('/notes', { text: 'x', tags: 'nope' })).status, 400);
});

test('unknown route 404, wrong method 405', async () => {
  assert.equal((await fetch(`${base}/nope`)).status, 404);
  assert.equal((await fetch(`${base}/health`, { method: 'DELETE' })).status, 405);
});

test('GET /events streams new notes', async () => {
  const ac = new AbortController();
  const res = await fetch(`${base}/events`, { signal: ac.signal });
  assert.equal(res.headers.get('content-type'), 'text/event-stream');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '';

  await reader.read(); // ": connected"
  await post('/notes', { text: 'live!' });

  while (!text.includes('live!')) {
    const { value } = await reader.read();
    text += decoder.decode(value);
  }
  assert.match(text, /event: created/);
  ac.abort();
});
