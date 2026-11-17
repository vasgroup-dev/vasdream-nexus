import { randomBytes } from 'node:crypto';
import http from 'node:http';
import pg from 'pg';
import { createApp } from '../src/app.js';
import { createPool } from '../src/db.js';
import { createLogger } from '../src/log.js';
import { createLimiter } from '../src/ratelimit.js';
import { migrate } from '../src/migrate.js';

export const OWNER = 'vasdream_site_t_owner';
export const APP = 'vasdream_site_t_app';
export const ORIGIN = 'https://www.vasdream.com';
const ADMIN_URL = process.env.TEST_PG_ADMIN_URL || 'postgres://127.0.0.1:5432/postgres';

async function ensureRole(admin, name) {
  try {
    await admin.query(`create role ${name} login`);
  } catch (e) {
    if (e.code !== '42710' && e.code !== '23505') throw e;
  }
}

// Throwaway database, migrated as the owner role; the service connects as the limited app role.
export async function createTestDb() {
  const admin = new pg.Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await ensureRole(admin, OWNER);
  await ensureRole(admin, APP);
  const name = `vasdream_site_test_${randomBytes(5).toString('hex')}`;
  await admin.query(`create database ${name} owner ${OWNER}`);
  const u = new URL(ADMIN_URL);
  const url = (user) => `postgres://${user}@${u.host}/${name}`;
  const db = {
    name,
    ownerUrl: url(OWNER),
    appUrl: url(APP),
    migrate: () => migrate({ url: db.ownerUrl, appRole: APP }),
    async ownerQuery(sql, params) {
      const c = new pg.Client({ connectionString: db.ownerUrl });
      await c.connect();
      try { return await c.query(sql, params); } finally { await c.end(); }
    },
    rows: async () => (await db.ownerQuery('select * from form_submissions order by id')).rows,
    clear: () => db.ownerQuery('truncate form_submissions restart identity'),
    async drop() {
      await admin.query(`drop database if exists ${name} with (force)`);
      await admin.end();
    },
  };
  await db.migrate();
  return db;
}

// Mounts the app on a real port. Resend is a mock: `resend.calls` records every would-be email.
export async function startApp(db, { config = {}, resendStatus = 200, resendThrows = false } = {}) {
  const resend = { calls: [], status: resendStatus, throws: resendThrows };
  const fetchImpl = async (url, init) => {
    resend.calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    if (resend.throws) throw new Error('network down');
    return new Response(resend.status < 300 ? '{"id":"x"}' : '{"message":"bad key"}', { status: resend.status });
  };
  const cfg = {
    allowedOrigins: [ORIGIN, 'https://vasdream.com'],
    mailTo: 'project@vasgroup.net',
    mailFrom: 'VasDream Website <forms@vasgroup.al>',
    resendApiKey: 're_test_secret_key',
    rateMax: 100,
    rateWindowMs: 10 * 60 * 1000,
    ...config,
  };
  const pool = createPool(db.appUrl);
  const logs = [];
  const log = createLogger('debug', (line) => logs.push(line));
  const app = createApp({ pool, config: cfg, log, fetchImpl, limiter: createLimiter() });
  const server = http.createServer(app.handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;

  async function call(method, path, { body, raw, headers = {} } = {}) {
    const h = { ...headers };
    let payload;
    if (raw !== undefined) payload = raw;
    else if (body !== undefined) payload = JSON.stringify(body);
    if (payload !== undefined && !h['content-type']) h['content-type'] = 'application/json';
    const res = await fetch(base + path, { method, headers: h, body: payload });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not json */ }
    return { status: res.status, json, headers: res.headers, text };
  }
  return {
    base, call, resend, logs, pool,
    post: (body, headers = { origin: ORIGIN }) => call('POST', '/api/forms', { body, headers }),
    async close() {
      await new Promise((r) => { server.close(r); server.closeAllConnections(); });
      await pool.end();
    },
  };
}
