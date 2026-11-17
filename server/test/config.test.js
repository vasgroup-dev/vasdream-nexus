import assert from 'node:assert/strict';
import http from 'node:http';
import { test } from 'node:test';
import { loadConfig } from '../src/config.js';
import { shutdown } from '../src/server.js';

const base = { DATABASE_URL: 'postgres://x@h/db' };

test('production refuses to start without RESEND_API_KEY', () => {
  assert.throws(() => loadConfig({ ...base, NODE_ENV: 'production' }), /RESEND_API_KEY/);
  assert.equal(loadConfig({ ...base, NODE_ENV: 'production', RESEND_API_KEY: 're_x' }).resendApiKey, 're_x');
  assert.equal(loadConfig(base).resendApiKey, ''); // dev and tests may run without
});

test('defaults', () => {
  const c = loadConfig(base);
  assert.equal(c.rateMax, 20);
  assert.equal(c.port, 3980);
  assert.equal(c.mailTo, 'project@vasgroup.net');
  assert.deepEqual(c.allowedOrigins, ['https://www.vasdream.com', 'https://vasdream.com']);
});

test('shutdown lets an in-flight request finish before closing', async () => {
  const server = http.createServer((req, res) => setTimeout(() => res.end('done'), 300));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const pending = fetch(`http://127.0.0.1:${port}/`).then((r) => r.text());
  await new Promise((r) => setTimeout(r, 50));
  let poolEnded = false;
  const pool = { end: async () => { poolEnded = true; } };
  await shutdown({ server, pool });
  assert.equal(await pending, 'done');
  assert.equal(poolEnded, true);
  assert.equal(server.listening, false);
});

test('shutdown gives up after the time cap', async () => {
  const server = http.createServer(() => { /* never answers */ });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const p = fetch(`http://127.0.0.1:${server.address().port}/`).catch(() => 'closed');
  await new Promise((r) => setTimeout(r, 50));
  const t = Date.now();
  await shutdown({ server, pool: { end: async () => {} }, timeoutMs: 200 });
  assert.ok(Date.now() - t < 2000);
  assert.equal(await p, 'closed');
});
