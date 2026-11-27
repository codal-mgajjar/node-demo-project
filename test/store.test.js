import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NoteStore } from '../src/lib/store.js';

let file;
let store;

beforeEach(async () => {
  const dir = await mkdtemp(join(tmpdir(), 'jotter-'));
  file = join(dir, 'notes.json');
  store = new NoteStore(file);
});

test('starts empty when file does not exist', async () => {
  assert.deepEqual(await store.list(), []);
});

test('add persists to disk', async () => {
  const note = await store.add({ text: '  buy milk ', tags: ['Home', 'home'] });
  assert.equal(note.text, 'buy milk');
  assert.deepEqual(note.tags, ['home']);

  const onDisk = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(onDisk.length, 1);
  assert.equal(onDisk[0].id, note.id);
});

test('rejects empty text', async () => {
  await assert.rejects(store.add({ text: '   ' }), /text is required/);
});

test('get works with a short id prefix', async () => {
  const note = await store.add({ text: 'hello' });
  const found = await store.get(note.id.slice(0, 6));
  assert.equal(found.id, note.id);
});

test('get throws 404 for unknown id', async () => {
  await assert.rejects(store.get('nope'), (err) => err.status === 404);
});

test('list filters by tag, query and done', async () => {
  await store.add({ text: 'write tests', tags: ['work'] });
  const b = await store.add({ text: 'go running', tags: ['health'] });
  await store.update(b.id, { done: true });

  assert.equal((await store.list({ tag: 'work' })).length, 1);
  assert.equal((await store.list({ q: 'RUN' })).length, 1);
  assert.equal((await store.list({ done: false })).length, 1);
});

test('concurrent adds do not lose writes', async () => {
  await Promise.all(Array.from({ length: 20 }, (_, i) => store.add({ text: `n${i}` })));

  const fresh = new NoteStore(file); // re-read from disk
  assert.equal((await fresh.list()).length, 20);
});

test('emits events', async () => {
  const seen = [];
  store.on('created', () => seen.push('created'));
  store.on('removed', () => seen.push('removed'));

  const n = await store.add({ text: 'temp' });
  await store.remove(n.id);
  assert.deepEqual(seen, ['created', 'removed']);
});
