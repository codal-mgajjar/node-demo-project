#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { loadConfig } from '../src/lib/config.js';
import { NoteStore } from '../src/lib/store.js';
import fmt from '../src/legacy/format.cjs';

const usage = `
jot - tiny notes from the terminal

  jot add <text...> [-t tag]...   add a note
  jot ls [-t tag] [--all|--done]  list notes (open ones by default)
  jot find <query>                search note text
  jot done <id>                   mark as done
  jot undo <id>                   mark as not done
  jot rm <id>                     delete a note
  jot serve [-p port]             start the HTTP API

  --json      print raw json
  -h, --help  this message

ids can be shortened to the first few chars.
`;

const { values: opts, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    tag: { type: 'string', short: 't', multiple: true },
    all: { type: 'boolean', short: 'a' },
    done: { type: 'boolean' },
    json: { type: 'boolean' },
    port: { type: 'string', short: 'p' },
    help: { type: 'boolean', short: 'h' },
  },
});

const [cmd, ...rest] = positionals;
const config = loadConfig();
const store = new NoteStore(config.file);

function print(notes) {
  if (opts.json) return console.log(JSON.stringify(notes, null, 2));
  if (!notes.length) return console.log('nothing here.');
  notes.forEach((n) => console.log(fmt.noteRow(n)));
}

function needId() {
  if (!rest[0]) throw new Error(`usage: jot ${cmd} <id>`);
  return rest[0];
}

const commands = {
  async add() {
    const note = await store.add({ text: rest.join(' '), tags: opts.tag ?? [] });
    console.log(`added ${note.id.slice(0, 8)}`);
  },

  async ls() {
    const filter = { tag: opts.tag?.[0] };
    if (opts.done) filter.done = true;
    else if (!opts.all) filter.done = false;
    print(await store.list(filter));
  },

  async find() {
    if (!rest.length) throw new Error('usage: jot find <query>');
    print(await store.list({ q: rest.join(' ') }));
  },

  async done() {
    const n = await store.update(needId(), { done: true });
    console.log(`done: ${n.text}`);
  },

  async undo() {
    const n = await store.update(needId(), { done: false });
    console.log(`reopened: ${n.text}`);
  },

  async rm() {
    const n = await store.remove(needId());
    console.log(`removed: ${n.text}`);
  },

  async serve() {
    if (opts.port) process.env.PORT = opts.port;
    // lazy import - no need to load http stuff for normal commands
    await import('../src/server.js');
  },
};

if (opts.help || !cmd) {
  console.log(usage);
} else if (!commands[cmd]) {
  console.error(`unknown command "${cmd}"\n${usage}`);
  process.exitCode = 2;
} else {
  try {
    await commands[cmd]();
  } catch (err) {
    console.error(`error: ${err.message}`);
    process.exitCode = 1;
  }
}
