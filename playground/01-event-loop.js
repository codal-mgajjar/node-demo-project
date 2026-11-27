// Guess the output order before running this!
//   node playground/01-event-loop.js
import { readFile } from 'node:fs';

console.log('1. sync - script start');

setTimeout(() => console.log('6. setTimeout 0 (timers phase)'), 0);
setImmediate(() => console.log('7. setImmediate (check phase)'));

readFile(import.meta.filename, () => {
  console.log('8. fs callback (poll phase)');

  // inside an I/O callback, setImmediate ALWAYS beats setTimeout(0)
  setTimeout(() => console.log('10. timeout from inside I/O'), 0);
  setImmediate(() => console.log('9. immediate from inside I/O'));
});

Promise.resolve().then(() => console.log('3. promise.then (microtask)'));
queueMicrotask(() => console.log('4. queueMicrotask (microtask)'));
process.nextTick(() => console.log('5. process.nextTick'));

console.log('2. sync - script end');

// Gotcha I hit: in CommonJS nextTick prints BEFORE the promise callbacks.
// Here it's after, because an ES module body is itself evaluated inside a
// microtask, so the promise queue drains first. Rename to .cjs (and swap the
// import for require) to see the "textbook" order.
//
// Also: at the top level 6 and 7 can swap between runs - depends on how fast
// the loop starts vs the 1ms timer threshold. Inside I/O (9/10) it's fixed.

// --- blocking demo ---
// uncomment to see why you never do heavy sync work on the main thread:
// a 2s busy loop delays EVERY callback above, timers included.
//
// const end = Date.now() + 2000;
// while (Date.now() < end) {}
// console.log('finally unblocked');
