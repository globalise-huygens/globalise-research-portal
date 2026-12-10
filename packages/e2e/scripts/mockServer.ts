import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

// Server-side requests of the app during e2e tests:
// 1. E2E_MOCK_MODE=record: Forward to the live services and save each response
// 2. Otherwise: Serve the saved responses, never contact the live services
const isRecording = process.env.E2E_MOCK_MODE === 'record';

const upstreams: Upstream[] = [
  { name: 'elasticsearch', port: 9200, url: 'https://search.globalise.nl' },
  {
    name: 'facets',
    port: 9201,
    url: 'https://objectstore.surf.nl/87435b768620494e8e911c83d1997f24:globalise-data/objects/inventory',
  },
];

type Upstream = {
  name: string;
  port: number;
  url: string;
};

type RecordedResponse = {
  request: { method: string; url: string; body: string };
  status: number;
  contentType: string;
  body: unknown;
};

for (const upstream of upstreams) {
  createServer((request, response) => {
    void respond(upstream, request, response);
  }).listen(upstream.port, () => {
    console.log(`[mock ${upstream.name}] ${isRecording ? 'Recording' : 'Replaying'} on port ${upstream.port}`);
  });
}

async function respond(upstream: Upstream, request: IncomingMessage, response: ServerResponse) {
  const { method = 'GET', url = '/' } = request;
  const body = await readBody(request);
  const key = createHash('sha256').update(`${method} ${url}\n${body}`).digest('hex').slice(0, 16);
  const fixturesDir = new URL(`../fixtures/server/${upstream.name}/`, import.meta.url);
  const file = new URL(`${key}.json`, fixturesDir);

  if (isRecording) {
    const upstreamResponse = await fetch(upstream.url + url, {
      method,
      headers: {
        'accept': request.headers.accept ?? '*/*',
        'content-type': request.headers['content-type'] ?? 'application/json',
      },
      body: body === '' ? undefined : body,
    });
    const recorded: RecordedResponse = {
      request: { method, url, body },
      status: upstreamResponse.status,
      contentType: upstreamResponse.headers.get('content-type') ?? 'application/json',
      body: await upstreamResponse.json(),
    };
    mkdirSync(fixturesDir, { recursive: true });
    writeFileSync(file, `${JSON.stringify(recorded, null, 2)}\n`);
  }

  if (!existsSync(file)) {
    console.error(`[mock ${upstream.name}] No recorded response for ${method} ${url}, record with E2E_MOCK_MODE=record`);
    response.writeHead(501).end();
    return;
  }

  const recorded = JSON.parse(readFileSync(file, 'utf8')) as RecordedResponse;
  console.log(`[mock ${upstream.name}] ${method} ${url} -> ${key}.json`);
  response.writeHead(recorded.status, {
    'content-type': recorded.contentType,
    // Elasticsearch client rejects responses without this header
    'x-elastic-product': 'Elasticsearch',
  }).end(JSON.stringify(recorded.body));
}

async function readBody(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString();
}
