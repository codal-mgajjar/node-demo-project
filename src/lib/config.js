import { resolve, join } from 'node:path';

const root = resolve(import.meta.dirname, '..', '..');

export function loadConfig(env = process.env) {
  const port = Number(env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`PORT looks wrong: ${env.PORT}`);
  }

  return {
    port,
    host: env.HOST || '127.0.0.1',
    file: env.JOT_FILE ? resolve(env.JOT_FILE) : join(root, 'data', 'notes.json'),
  };
}
