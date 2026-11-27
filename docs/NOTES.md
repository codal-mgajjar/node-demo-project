# Notes to self

Stuff I learned (or got wrong first) while building this.

## Runtime

- Node = V8 (runs the JS) + libuv (event loop, thread pool, async I/O) + the built-in modules on top.
- One JS thread. fs/crypto/dns work goes to libuv's thread pool (4 threads by default, `UV_THREADPOOL_SIZE`), network I/O uses the OS's async APIs instead.
- So "non-blocking" only holds as long as *my* code doesn't block. A long `while` loop or `JSON.parse` on a huge string freezes every request.

## Event loop

Phases, roughly: **timers → pending callbacks → poll (I/O) → check (setImmediate) → close**.

Between each callback, Node drains:
1. the `process.nextTick` queue
2. the promise microtask queue

Things that surprised me:
- `setTimeout(fn, 0)` vs `setImmediate(fn)` at top level is *not* deterministic. Inside an I/O callback, immediate always wins.
- In an **ES module**, promise callbacks ran before `nextTick`. The module body is evaluated inside a microtask so the promise queue gets drained first. In a `.cjs` file it's the other way round. (see `playground/01-event-loop.js`)

## Promises / async-await

- `async` functions always return a promise. `await` just pauses that function, not the process.
- `await` in a `for` loop = sequential. `Promise.all(arr.map(...))` = parallel. Pick deliberately.
- `forEach(async ...)` doesn't wait for anything. Use `for...of` or `Promise.all`.
- `all` fails fast, `allSettled` never rejects, `race` = first to settle (good for timeouts), `any` = first to succeed.
- Unhandled rejections crash the process (since Node 15). Good, honestly.

### Bug I wrote in the store

`load()` cached the loading promise, and callers used the value it resolved with. Then `remove()` did `this.#notes = this.#notes.filter(...)`, a *new* array. Every later `load()` still returned the old array from the cached promise, so deleted notes came back. Fix: await the cached promise but return `this.#notes`. The test for `DELETE` → `GET` = 404 caught it.

### Write queue

Two `add()` calls at the same time both call `writeFile` and can interleave. Chaining each save onto the previous one (`this.#writeChain = this.#writeChain.then(...)`) serialises them without needing a lock. I added `.catch(() => {})` before `.then` so one failed write doesn't poison the chain forever.

## Modules

- `"type": "module"` in package.json → `.js` files are ESM. `.cjs` forces CommonJS, `.mjs` forces ESM.
- ESM can `import` CJS: `module.exports` becomes the default export, and Node tries to detect named exports too.
- No `require`, `__dirname`, `__filename` in ESM. Use `createRequire(import.meta.url)` and `import.meta.dirname` / `import.meta.filename`.
- `import()` is dynamic and returns a promise. I use it so `jot ls` doesn't load the http server code.
- Top-level await only works in ESM.

## npm

- `bin` in package.json + a `#!/usr/bin/env node` shebang + `chmod +x` = installable CLI. `npm link` for local testing.
- `engines` documents the min Node version (npm only warns unless `engine-strict` is on).
- `npm run` adds `node_modules/.bin` to PATH. `npm test` / `npm start` don't need `run`.
- `node --watch` replaced nodemon for my use.
- `node --test` with no args finds `*.test.js` files. Passing a directory (`node --test test/`) didn't work on Node 26 - it tries to run it as a file.

## Streams

- `req` is a Readable, so `for await (const chunk of req)` reads the body. Check size as you go or someone can send you 2GB.
- `res` is a Writable. For SSE I just never call `res.end()` and keep `res.write()`-ing. Remember to remove the listeners on `close` or you leak them.

## TODO / maybe later

- [ ] swap the hand-rolled router for something like express/fastify and compare
- [ ] Dockerfile
- [ ] sqlite instead of the json file (`node:sqlite` is built in now)
