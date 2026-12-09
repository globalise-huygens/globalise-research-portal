import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FastResponse, serve } from 'srvx/node';
import { staticMiddleware } from 'srvx/static';
import toobusy from 'toobusy-js';
import handler from './dist/server/server.js';

globalThis.Response = FastResponse;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const host = process.env.HOST || '0.0.0.0';
const maxLag = process.env.MAX_LAG ? parseInt(process.env.MAX_LAG, 10) : 70;

toobusy.maxLag(maxLag);

const server = serve({
  port,
  hostname: host,
  fetch: handler.fetch,
  middleware: [
    staticMiddleware({ dir: path.resolve(__dirname, './dist/client') }),
    rejectWhenTooBusy,
  ],
});

function rejectWhenTooBusy(request, next) {
  if (!toobusy()) {
    return next();
  }
  if (!isServerFn(request)) {
    return next();
  }
  return new Response('The server is busy, please try again later.', {
    status: 503,
    headers: { 'content-type': 'text/plain', 'retry-after': '5' },
  });
}

function isServerFn(request) {
  return new URL(request.url).pathname.startsWith('/_serverFn/');
}

await server.ready();
console.log(`Server listening on http://${host}:${port}`);
