import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';

export class NotFoundError extends Error {
  constructor(id) {
    super(`No note matching "${id}"`);
    this.status = 404;
  }
}

// JSON-file backed store. Emits 'created' / 'updated' / 'removed' so the
// server can push changes out over SSE.
export class NoteStore extends EventEmitter {
  #file;
  #notes;
  #loading = null;
  #writeChain = Promise.resolve();

  constructor(file) {
    super();
    this.#file = file;
  }

  // cache the promise, not the result - otherwise two callers hitting
  // load() at the same time would both read the file
  async load() {
    this.#loading ??= this.#readFromDisk();
    await this.#loading;
    return this.#notes; // not the promise's value - remove() swaps the array out
  }

  async #readFromDisk() {
    try {
      this.#notes = JSON.parse(await readFile(this.#file, 'utf8'));
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      this.#notes = []; // first run, no file yet
    }
  }

  async list({ tag, q, done } = {}) {
    let notes = await this.load();
    if (tag) notes = notes.filter((n) => n.tags.includes(tag));
    if (q) notes = notes.filter((n) => n.text.toLowerCase().includes(q.toLowerCase()));
    if (done !== undefined) notes = notes.filter((n) => n.done === done);
    return notes;
  }

  // accepts full id or a short prefix (what the CLI prints)
  async get(id) {
    const notes = await this.load();
    const matches = notes.filter((n) => n.id === id || n.id.startsWith(id));
    if (!id || matches.length !== 1) throw new NotFoundError(id);
    return matches[0];
  }

  async add({ text, tags = [] }) {
    if (typeof text !== 'string' || !text.trim()) {
      throw Object.assign(new Error('text is required'), { status: 400 });
    }
    const notes = await this.load();
    const note = {
      id: randomUUID(),
      text: text.trim(),
      tags: [...new Set(tags.map((t) => t.toLowerCase()))],
      done: false,
      createdAt: new Date().toISOString(),
    };
    notes.push(note);
    await this.#save();
    this.emit('created', note);
    return note;
  }

  async update(id, patch) {
    const note = await this.get(id);
    if (typeof patch.text === 'string' && patch.text.trim()) note.text = patch.text.trim();
    if (typeof patch.done === 'boolean') note.done = patch.done;
    if (Array.isArray(patch.tags)) note.tags = patch.tags;
    note.updatedAt = new Date().toISOString();
    await this.#save();
    this.emit('updated', note);
    return note;
  }

  async remove(id) {
    const note = await this.get(id);
    this.#notes = this.#notes.filter((n) => n !== note);
    await this.#save();
    this.emit('removed', note);
    return note;
  }

  // Writes are queued on a promise chain so they never overlap.
  // Write to a tmp file then rename -> no half-written json if we crash.
  #save() {
    const next = this.#writeChain
      .catch(() => {}) // one failed write shouldn't block every write after it
      .then(async () => {
        await mkdir(dirname(this.#file), { recursive: true });
        const tmp = `${this.#file}.tmp`;
        await writeFile(tmp, JSON.stringify(this.#notes, null, 2));
        await rename(tmp, this.#file);
      });
    this.#writeChain = next;
    return next;
  }
}
