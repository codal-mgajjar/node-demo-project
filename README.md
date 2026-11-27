# jotter

A small notes app I built while working through Node.js fundamentals. It's a CLI **and** a tiny HTTP API that share the same storage layer. No dependencies, just Node's built-in modules.

Topics I wanted to practise:

- modern JS (ESM, classes with `#private` fields, `??=`, optional chaining, top-level await)
- how the event loop actually orders things
- promises → async/await, and running things in parallel vs in sequence
- ESM vs CommonJS interop
- npm scripts, `bin`, `engines`
- streams (request bodies, Server-Sent Events)

## Setup

Needs Node 20.11+ (`nvm use` picks up `.nvmrc`).

```sh
git clone <this repo>
cd jotter
npm link        # optional - makes `jot` available globally
```

## CLI

```sh
jot add finish the node ticket -t work
jot add buy milk -t home
jot ls                 # open notes
jot ls --all           # include done ones
jot ls -t work --json
jot find milk
jot done b6b9          # short ids are fine
jot rm b6b9
```

Without `npm link` just use `node bin/jot.js ...`.

Notes are saved to `data/notes.json` by default. Set `JOT_FILE` to put them somewhere else.

## HTTP API

```sh
npm start              # or: npm run dev (restarts on file change)
jot serve -p 4000      # same thing from the cli
```

| method | path          | notes                                  |
| ------ | ------------- | -------------------------------------- |
| GET    | `/health`     |                                        |
| GET    | `/notes`      | `?tag=work`, `?q=milk`, `?done=true`   |
| POST   | `/notes`      | `{ "text": "...", "tags": ["x"] }`     |
| GET    | `/notes/:id`  | full or short id                       |
| PATCH  | `/notes/:id`  | `{ "done": true }`, `text`, `tags`     |
| DELETE | `/notes/:id`  |                                        |
| GET    | `/events`     | SSE stream - created/updated/removed   |

Try the live stream in one terminal:

```sh
curl -N localhost:3000/events
```

and add a note from another:

```sh
curl -X POST localhost:3000/notes -d '{"text":"hello from curl"}'
```

## Playground

Small standalone scripts for poking at the concepts. Read the comments, guess the output, then run.

```sh
npm run play:loop       # event loop phases, microtasks vs macrotasks
npm run play:promises   # all / allSettled / race / any / promisify
npm run play:async      # sequential vs parallel, forEach gotcha, async iterators
npm run play:modules    # ESM <-> CJS, createRequire, dynamic import
```

## Tests

```sh
npm test
```

Uses the built-in `node:test` runner. The server tests start the app on a random port and hit it with `fetch`.

## Layout

```
bin/jot.js              CLI entry (parseArgs, lazy-imports the server for `serve`)
src/app.js              http server + tiny router, SSE endpoint
src/server.js           starts listening, handles SIGINT/SIGTERM
src/lib/store.js        JSON file store (EventEmitter, queued atomic writes)
src/lib/config.js       env -> config
src/legacy/format.cjs   CommonJS module on purpose, imported from ESM
playground/             learning scripts
test/                   node:test tests
docs/NOTES.md           things I learned / got wrong along the way
```
