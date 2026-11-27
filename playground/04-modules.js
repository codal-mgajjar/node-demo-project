// ESM vs CommonJS, side by side.
// package.json has "type": "module" so .js = ESM here, .cjs = CommonJS.

import { createRequire } from 'node:module';
import fmt from '../src/legacy/format.cjs'; // cjs module.exports -> default import
import { timeAgo } from '../src/legacy/format.cjs'; // named import also works (node detects it)

console.log('default import keys:', Object.keys(fmt));
console.log('named import:', timeAgo(new Date(Date.now() - 5 * 60_000).toISOString()));

// require() isn't defined in ESM, but you can build one
const require = createRequire(import.meta.url);
const pkg = require('../package.json');
console.log(`package: ${pkg.name}@${pkg.version}, type=${pkg.type}`);

// ESM replacements for __dirname / __filename (node 20.11+)
console.log('import.meta.dirname :', import.meta.dirname);
console.log('import.meta.filename:', import.meta.filename);

// dynamic import - loads on demand, returns a promise
const { loadConfig } = await import('../src/lib/config.js');
console.log('config via dynamic import:', loadConfig());

// ESM imports are live bindings + cached: importing twice gives the same module object
const a = await import('../src/lib/config.js');
const b = await import('../src/lib/config.js');
console.log('same module instance?', a === b);

// top-level await only works in ESM - this whole file is using it
