import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { retryUnsent } from '../src/retry.js';
import { createPool } from '../src/db.js';
import { createLogger } from '../src/log.js';
import { ORIGIN, createTestDb, startApp } from './helpers.js';

let db; let pool;
before(async () => { db = await createTestDb(); pool = createPool(db.appUrl); });
after(async () => { await pool.end(); await db.drop(); });
beforeEach(async () => { await db.clear(); });

const hotel = { hotelName: 'Hotel Sunrise', contactName: 'Ben', email: 'ben@hotel.al', location: 'Saranda' };
const cfg = { resendApiKey: 're_test_secret_key', mailTo: 'project@vasgroup.net', mailFrom: 'VasDream Website <forms@vasgroup.al>', retryMaxAttempts: 3 };
const log = createLogger('silent');
const mockFetch = (calls, status = 200) => async (url, init) => {
  calls.push(JSON.parse(init.body));
  return new Response(status < 300 ? '{}' : 'nope', { status });
};
const backdate = (secs) => db.ownerQuery(`update form_submissions set received_at = now() - make_interval(secs => ${secs})`);

async function failedRow() {
  const app = await startApp(db, { resendStatus: 500 });
  try { await app.post({ formType: 'hotel', data: hotel }, { origin: ORIGIN }); } finally { await app.close(); }
  assert.equal((await db.rows())[0].attempts, 1);
}

test('a failed email is resent later and the row is updated', async () => {
  await failedRow();
  await backdate(120);
  const calls = [];
  const n = await retryUnsent({ pool, config: cfg, log, fetchImpl: mockFetch(calls) });
  assert.equal(n, 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].subject, 'New Hotel Listing Request - Hotel Sunrise');
  assert.equal(calls[0].reply_to, 'ben@hotel.al');
  const row = (await db.rows())[0];
  assert.equal(row.email_sent, true);
  assert.equal(row.email_error, null);
  assert.equal(row.attempts, 2);
  assert.equal(await retryUnsent({ pool, config: cfg, log, fetchImpl: mockFetch(calls) }), 0); // nothing left
  assert.equal(calls.length, 1);
});

test('rows younger than a minute are left alone', async () => {
  await failedRow();
  const calls = [];
  assert.equal(await retryUnsent({ pool, config: cfg, log, fetchImpl: mockFetch(calls) }), 0);
  assert.equal(calls.length, 0);
});

test('stops after the maximum number of attempts', async () => {
  await failedRow();
  await backdate(120);
  const calls = [];
  for (let i = 0; i < 5; i++) await retryUnsent({ pool, config: cfg, log, fetchImpl: mockFetch(calls, 500) });
  assert.equal(calls.length, 2); // attempts 2 and 3; the first try was the original request
  const row = (await db.rows())[0];
  assert.equal(row.attempts, 3);
  assert.equal(row.email_sent, false);
  assert.match(row.email_error, /\[500\]/);
});

test('without an API key the retry does nothing', async () => {
  await failedRow();
  await backdate(120);
  const calls = [];
  assert.equal(await retryUnsent({ pool, config: { ...cfg, resendApiKey: '' }, log, fetchImpl: mockFetch(calls) }), 0);
  assert.equal(calls.length, 0);
  assert.equal((await db.rows())[0].attempts, 1);
});
