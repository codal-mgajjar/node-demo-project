import { setTimeout as sleep } from 'node:timers/promises';
import { NoteStore } from '../src/lib/store.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function task(name, ms) {
  await sleep(ms);
  return name;
}

// 1. sequential vs parallel - the classic mistake
console.time('sequential');
await task('a', 200);
await task('b', 200);
await task('c', 200);
console.timeEnd('sequential'); // ~600ms

console.time('parallel');
await Promise.all([task('a', 200), task('b', 200), task('c', 200)]);
console.timeEnd('parallel'); // ~200ms

// 2. await in a loop vs map
const ids = [1, 2, 3];
console.time('for..of await');
for (const id of ids) await task(id, 100);
console.timeEnd('for..of await');

console.time('map + Promise.all');
await Promise.all(ids.map((id) => task(id, 100)));
console.timeEnd('map + Promise.all');

// forEach does NOT wait for async callbacks
let count = 0;
ids.forEach(async (id) => {
  await task(id, 10);
  count++;
});
console.log('count right after forEach:', count, '(expected 3, got 0 - forEach ignores the promises)');

// 3. errors - try/catch works like sync code
async function mightFail() {
  await sleep(10);
  throw new Error('boom');
}
try {
  await mightFail();
} catch (err) {
  console.log('caught with try/catch:', err.message);
}

// 4. async iteration - for await over an async generator
async function* ticker(limit) {
  for (let i = 1; i <= limit; i++) {
    await sleep(50);
    yield i;
  }
}
for await (const tick of ticker(3)) console.log('tick', tick);

// 5. the real store - fire 5 adds at once, the write queue keeps the file consistent
const store = new NoteStore(join(tmpdir(), `jotter-play-${process.pid}.json`));
await Promise.all([1, 2, 3, 4, 5].map((n) => store.add({ text: `note ${n}` })));
console.log('notes saved concurrently:', (await store.list()).length);

// 6. AbortController - cancel something in flight
const ac = new AbortController();
setTimeout(() => ac.abort(), 50);
try {
  await sleep(1000, null, { signal: ac.signal });
} catch (err) {
  console.log('aborted:', err.name);
}
