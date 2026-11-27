import { createServer } from 'node:http';
import { NoteStore } from './lib/store.js';

const MAX_BODY = 32 * 1024;

function send(res, status, data) {
  const body = data === undefined ? '' : JSON.stringify(data);
  res.writeHead(status, {
    'content-type': 'application/json',
    'content-length': Buffer.byteLength(body),
  });
  res.end(body);
}

function badRequest(msg) {
  return Object.assign(new Error(msg), { status: 400 });
}

// req is a readable stream, so for-await just works here
async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error('body too big'), { status: 413 });
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    throw badRequest('invalid json');
  }
}

// Server-Sent Events - keeps the response open and writes whenever the
// store emits something. Good way to see the event loop + emitters together.
function streamEvents(req, res, store) {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  res.write(': connected\n\n');

  const handlers = {};
  for (const type of ['created', 'updated', 'removed']) {
    handlers[type] = (note) => res.write(`event: ${type}\ndata: ${JSON.stringify(note)}\n\n`);
    store.on(type, handlers[type]);
  }

  // don't leak listeners when the client goes away
  req.on('close', () => {
    for (const [type, fn] of Object.entries(handlers)) store.off(type, fn);
  });
}

export function createApp({ file, store = new NoteStore(file), log = console.log } = {}) {
  const routes = [
    ['GET', /^\/health$/, () => ({ ok: true, uptime: Math.round(process.uptime()) })],

    ['GET', /^\/notes$/, (req, url) => {
      const done = url.searchParams.get('done');
      return store.list({
        tag: url.searchParams.get('tag') ?? undefined,
        q: url.searchParams.get('q') ?? undefined,
        done: done === null ? undefined : done === 'true',
      });
    }],

    ['POST', /^\/notes$/, async (req, url, res) => {
      const { text, tags } = await readJson(req);
      if (tags !== undefined && !Array.isArray(tags)) throw badRequest('tags must be an array');
      const note = await store.add({ text, tags });
      res.statusCode = 201;
      return note;
    }],

    ['GET', /^\/notes\/([\w-]+)$/, (req, url, res, id) => store.get(id)],
    ['PATCH', /^\/notes\/([\w-]+)$/, async (req, url, res, id) => store.update(id, await readJson(req))],
    ['DELETE', /^\/notes\/([\w-]+)$/, async (req, url, res, id) => {
      await store.remove(id);
      res.statusCode = 204;
    }],
  ];

  const server = createServer(async (req, res) => {
    const start = Date.now();
    const url = new URL(req.url, 'http://localhost');
    res.on('finish', () => log(`${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - start}ms`));

    if (req.method === 'GET' && url.pathname === '/events') {
      return streamEvents(req, res, store);
    }

    try {
      let pathMatched = false;
      for (const [method, pattern, handler] of routes) {
        const m = url.pathname.match(pattern);
        if (!m) continue;
        pathMatched = true;
        if (method !== req.method) continue;

        res.statusCode = 200;
        const data = await handler(req, url, res, ...m.slice(1));
        return send(res, res.statusCode, data);
      }
      send(res, pathMatched ? 405 : 404, { error: pathMatched ? 'method not allowed' : 'not found' });
    } catch (err) {
      const status = err.status ?? 500;
      if (status === 500) console.error(err);
      send(res, status, { error: status === 500 ? 'internal error' : err.message });
    }
  });

  server.store = store;
  return server;
}
