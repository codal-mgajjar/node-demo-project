import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';

// fake api call that resolves or rejects after `ms`
const fakeFetch = (name, ms, fail = false) =>
  new Promise((resolve, reject) => {
    setTimeout(() => (fail ? reject(new Error(`${name} failed`)) : resolve(name)), ms);
  });

console.log('--- chaining ---');
await fakeFetch('user', 50)
  .then((u) => {
    console.log('got', u);
    return fakeFetch('orders', 50); // returning a promise = it gets awaited by the next .then
  })
  .then((o) => console.log('got', o))
  .catch((e) => console.log('caught', e.message))
  .finally(() => console.log('chain finished'));

console.log('\n--- Promise.all (fails fast) ---');
try {
  await Promise.all([fakeFetch('a', 100), fakeFetch('b', 20, true), fakeFetch('c', 50)]);
} catch (e) {
  console.log('all() rejected with:', e.message);
}

console.log('\n--- Promise.allSettled (never rejects) ---');
const settled = await Promise.allSettled([fakeFetch('a', 30), fakeFetch('b', 10, true)]);
console.table(settled.map((r) => ({ status: r.status, value: r.value ?? r.reason.message })));

console.log('--- Promise.race - handy for timeouts ---');
const winner = await Promise.race([
  fakeFetch('slow api', 500),
  sleep(100).then(() => 'timeout!'),
]);
console.log('race winner:', winner);

console.log('\n--- Promise.any (first success) ---');
console.log('any:', await Promise.any([fakeFetch('x', 10, true), fakeFetch('mirror-2', 40), fakeFetch('mirror-1', 60)]));

console.log('\n--- promisify an old callback api ---');
function oldSchool(n, cb) {
  setTimeout(() => (n < 0 ? cb(new Error('negative')) : cb(null, n * 2)), 10);
}
const modern = promisify(oldSchool);
console.log('promisified result:', await modern(21));

console.log('\n--- Promise.withResolvers (node 22+) ---');
if (Promise.withResolvers) {
  const { promise, resolve } = Promise.withResolvers();
  setTimeout(() => resolve('resolved from outside'), 10);
  console.log(await promise);
} else {
  console.log('not available on this node version, skipping');
}
