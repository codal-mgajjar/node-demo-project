import { loadConfig } from './lib/config.js';
import { createApp } from './app.js';

const config = loadConfig();
const server = createApp({ file: config.file });

server.listen(config.port, config.host, () => {
  const { port } = server.address();
  console.log(`jotter listening on http://${config.host}:${port}`);
  console.log(`notes file: ${config.file}`);
});

function shutdown(signal) {
  console.log(`\n${signal} received, closing server...`);
  server.close(() => process.exit(0));
  server.closeAllConnections(); // SSE clients would otherwise keep us alive
  setTimeout(() => process.exit(1), 5000).unref();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
