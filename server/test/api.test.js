import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import pg from 'pg';
import { ORIGIN, createTestDb, startApp } from './helpers.js';

let db;
before(async () => { db = await createTestDb(); });
after(async () => { await db.drop(); });
beforeEach(async () => { await db.clear(); });

const agency = { companyName: 'Acme <Travel> & Co', contactName: 'Jane "J" O\'Neil', email: 'jane@acme.com', phone: '+355 1', website: 'https://acme.com', message: '<script>alert(1)</script>' };
const hotel = { hotelName: 'Hotel Sunrise', contactName: 'Ben', email: 'ben@hotel.al', location: 'Saranda', phone: '', rooms: 40 };

async function withApp(opts, fn) {
  const app = await startApp(db, opts);
  try { await fn(app); } finally { await app.close(); }
}

test('partner-agency: row stored, email sent with escaped HTML and reply_to', () => withApp({}, async (app) => {
  const r = await app.post({ formType: 'partner-agency', data: { ...agency, hp: '' } }, { origin: ORIGIN, 'user-agent': 'TestBrowser/1.0' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { success: true });
  assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
  const rows = await db.rows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].form_type, 'partner-agency');
  assert.equal(rows[0].data.companyName, 'Acme <Travel> & Co');
  assert.equal('hp' in rows[0].data, false);
  assert.equal(rows[0].user_agent, 'TestBrowser/1.0');
  assert.equal(rows[0].email_sent, true);
  assert.equal(rows[0].email_error, null);
  assert.equal(rows[0].attempts, 1);
  assert.ok(rows[0].received_at);
  assert.equal(app.resend.calls.length, 1);
  const c = app.resend.calls[0];
  assert.equal(c.url, 'https://api.resend.com/emails');
  assert.equal(c.headers.Authorization, 'Bearer re_test_secret_key');
  assert.equal(c.body.from, 'VasDream Website <forms@vasgroup.al>');
  assert.deepEqual(c.body.to, ['project@vasgroup.net']);
  assert.equal(c.body.subject, 'New Partner Request (Travel Agency) - Acme <Travel> & Co');
  assert.equal(c.body.reply_to, 'jane@acme.com');
  assert.ok(c.body.html.includes('Acme &lt;Travel&gt; &amp; Co'));
  assert.ok(c.body.html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(c.body.html.includes('Jane &quot;J&quot; O&#39;Neil'));
  assert.ok(!c.body.html.includes('<script>'));
  assert.ok(!app.logs.join('').includes('re_test_secret_key'));
}));

test('partner-api: subject and N/A fallbacks', () => withApp({}, async (app) => {
  const r = await app.post({ formType: 'partner-api', data: { companyName: 'Dev Co', contactName: 'Al', email: 'al@dev.co' } });
  assert.equal(r.status, 200);
  const c = app.resend.calls[0].body;
  assert.equal(c.subject, 'New Partner Request (API Integration) - Dev Co');
  assert.ok(c.html.includes('<strong>Phone:</strong> N/A'));
  assert.ok(c.html.includes('API Integration Partner Request'));
  assert.equal((await db.rows())[0].form_type, 'partner-api');
}));

test('hotel: row stored, numeric rooms kept as text, subject', () => withApp({}, async (app) => {
  const r = await app.post({ formType: 'hotel', data: hotel });
  assert.equal(r.status, 200);
  const rows = await db.rows();
  assert.equal(rows[0].data.rooms, '40');
  assert.equal('phone' in rows[0].data, false); // empty fields are not stored
  const c = app.resend.calls[0].body;
  assert.equal(c.subject, 'New Hotel Listing Request - Hotel Sunrise');
  assert.ok(c.html.includes('<strong>Location:</strong> Saranda'));
}));

test('subject is a single line; reply_to only for a valid-looking email', () => withApp({}, async (app) => {
  await app.post({ formType: 'partner-agency', data: { companyName: 'Evil\r\nBcc: x@y.z', contactName: 'A', email: 'not an email' } });
  const c = app.resend.calls[0].body;
  assert.ok(!/[\r\n]/.test(c.subject));
  assert.equal('reply_to' in c, false);
}));

test('missing required fields -> 400, nothing stored', () => withApp({}, async (app) => {
  const r = await app.post({ formType: 'hotel', data: { hotelName: 'H', contactName: 'C', email: 'a@b.co' } });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /Missing required fields: location/);
  const r2 = await app.post({ formType: 'partner-agency', data: { companyName: '   ', contactName: 'x', email: 'a@b.co' } });
  assert.equal(r2.status, 400);
  assert.equal((await db.rows()).length, 0);
  assert.equal(app.resend.calls.length, 0);
}));

test('bad formType and bad data -> 400', () => withApp({}, async (app) => {
  for (const body of [
    { formType: 'nope', data: agency },
    { formType: '__proto__', data: agency },
    { formType: 'toString', data: agency },
    { data: agency },
    { formType: 'hotel' },
    { formType: 'hotel', data: [1] },
  ]) {
    const r = await app.post(body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
  assert.equal((await db.rows()).length, 0);
}));

test('malformed JSON and non-object JSON -> 400', () => withApp({}, async (app) => {
  const r = await app.call('POST', '/api/forms', { raw: '{"formType": ', headers: { origin: ORIGIN } });
  assert.equal(r.status, 400);
  assert.equal(r.json.error, 'Invalid JSON');
  for (const raw of ['[]', '"x"', 'null', '5']) {
    assert.equal((await app.call('POST', '/api/forms', { raw, headers: { origin: ORIGIN } })).status, 400, raw);
  }
}));

test('body over 20 KB -> 413, with and without a declared length', () => withApp({}, async (app) => {
  const big = JSON.stringify({ formType: 'hotel', data: { ...hotel, message: 'x'.repeat(25 * 1024) } });
  const r = await app.call('POST', '/api/forms', { raw: big, headers: { origin: ORIGIN } });
  assert.equal(r.status, 413);
  // chunked body (no content-length)
  const res = await fetch(app.base + '/api/forms', {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, duplex: 'half',
    body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(big)); c.close(); } }),
  });
  assert.equal(res.status, 413);
  assert.equal((await db.rows()).length, 0);
}));

test('long fields are cut to 5000 characters', () => withApp({}, async (app) => {
  await app.post({ formType: 'partner-agency', data: { ...agency, message: 'm'.repeat(9000) } });
  assert.equal((await db.rows())[0].data.message.length, 5000);
}));

test('other Origin -> 403 (POST and preflight), nothing stored', () => withApp({}, async (app) => {
  const r = await app.post({ formType: 'hotel', data: hotel }, { origin: 'https://evil.example' });
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('access-control-allow-origin'), null);
  const p = await app.call('OPTIONS', '/api/forms', { headers: { origin: 'https://evil.example', 'access-control-request-method': 'POST' } });
  assert.equal(p.status, 403);
  assert.equal((await db.rows()).length, 0);
  assert.equal(app.resend.calls.length, 0);
}));

test('preflight for an allowed origin', () => withApp({}, async (app) => {
  for (const origin of [ORIGIN, 'https://vasdream.com']) {
    const p = await app.call('OPTIONS', '/api/forms', {
      headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
    });
    assert.equal(p.status, 204);
    assert.equal(p.headers.get('access-control-allow-origin'), origin);
    assert.match(p.headers.get('access-control-allow-methods'), /POST/);
    assert.match(p.headers.get('access-control-allow-headers'), /content-type/i);
    assert.match(p.headers.get('vary'), /Origin/);
  }
}));

test('honeypot: 200 success, nothing stored, nothing sent', () => withApp({}, async (app) => {
  const r = await app.post({ formType: 'partner-agency', data: { ...agency, hp: 'http://spam.example' } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { success: true });
  const r2 = await app.post({ formType: 'hotel', data: { hp: 'x' } }); // even with fields missing
  assert.equal(r2.status, 200);
  assert.equal((await db.rows()).length, 0);
  assert.equal(app.resend.calls.length, 0);
}));

test('Resend rejects: still 200, row saved with email_sent=false and the error', () => withApp({ resendStatus: 401 }, async (app) => {
  const r = await app.post({ formType: 'hotel', data: hotel });
  assert.equal(r.status, 200);
  const rows = await db.rows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email_sent, false);
  assert.match(rows[0].email_error, /\[401\]/);
  assert.ok(!rows[0].email_error.includes('re_test_secret_key'));
  assert.ok(app.logs.join('').includes('email failed'));
  assert.ok(!app.logs.join('').includes('re_test_secret_key'));
}));

test('Resend unreachable: still 200, error recorded', () => withApp({ resendThrows: true }, async (app) => {
  const r = await app.post({ formType: 'hotel', data: hotel });
  assert.equal(r.status, 200);
  const rows = await db.rows();
  assert.equal(rows[0].email_sent, false);
  assert.match(rows[0].email_error, /unreachable/);
}));

test('no RESEND_API_KEY: saved, no call, error says so', () => withApp({ config: { resendApiKey: '' } }, async (app) => {
  const r = await app.post({ formType: 'hotel', data: hotel });
  assert.equal(r.status, 200);
  assert.equal(app.resend.calls.length, 0);
  assert.match((await db.rows())[0].email_error, /not configured/);
}));

test('INSERT fails -> 500 and no email', async () => {
  const bad = { ...db, appUrl: db.appUrl.replace(/\/[^/]+$/, '/does_not_exist_db') };
  const app = await startApp(bad);
  try {
    const r = await app.post({ formType: 'hotel', data: hotel });
    assert.equal(r.status, 500);
    assert.equal(r.json.success, false);
    assert.equal(app.resend.calls.length, 0);
    const h = await app.call('GET', '/api/health');
    assert.equal(h.status, 503);
    assert.deepEqual(h.json, { ok: false, db: false, build: null });
  } finally { await app.close(); }
});

test('rate limit: per client IP via CF-Connecting-IP, then 429 with Retry-After', () => withApp({ config: { rateMax: 3 } }, async (app) => {
  const h = (ip) => ({ origin: ORIGIN, 'cf-connecting-ip': ip });
  for (let i = 0; i < 3; i++) assert.equal((await app.post({ formType: 'hotel', data: hotel }, h('1.1.1.1'))).status, 200);
  const blocked = await app.post({ formType: 'hotel', data: hotel }, h('1.1.1.1'));
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
  assert.equal(blocked.headers.get('access-control-allow-origin'), ORIGIN);
  assert.equal((await app.post({ formType: 'hotel', data: hotel }, h('2.2.2.2'))).status, 200); // another visitor is fine
  assert.equal((await db.rows()).length, 4);
}));

test('rate limit falls back to the socket address when no CF header', () => withApp({ config: { rateMax: 2 } }, async (app) => {
  assert.equal((await app.post({ formType: 'hotel', data: hotel })).status, 200);
  assert.equal((await app.post({ formType: 'hotel', data: hotel })).status, 200);
  assert.equal((await app.post({ formType: 'hotel', data: hotel })).status, 429);
}));

test('IP addresses are not stored', () => withApp({}, async (app) => {
  await app.post({ formType: 'hotel', data: hotel }, { origin: ORIGIN, 'cf-connecting-ip': '203.0.113.77' });
  const row = JSON.stringify((await db.rows())[0]);
  assert.ok(!row.includes('203.0.113.77'));
  assert.ok(!row.includes('127.0.0.1'));
  const cols = (await db.ownerQuery("select column_name from information_schema.columns where table_name='form_submissions'")).rows.map((r) => r.column_name).sort();
  assert.deepEqual(cols, ['attempts', 'data', 'email_error', 'email_sent', 'form_type', 'id', 'received_at', 'user_agent']);
}));

test('long user agent is truncated', () => withApp({}, async (app) => {
  await app.post({ formType: 'hotel', data: hotel }, { origin: ORIGIN, 'user-agent': 'u'.repeat(2000) });
  assert.equal((await db.rows())[0].user_agent.length, 300);
}));

test('health, 404 and wrong method', () => withApp({}, async (app) => {
  const h = await app.call('GET', '/api/health');
  assert.equal(h.status, 200);
  assert.deepEqual(h.json, { ok: true, db: true, build: null });
  assert.equal((await app.call('GET', '/nope')).status, 404);
  assert.equal((await app.call('GET', '/api/forms')).status, 405);
}));

test('the app role may insert/select/update the email columns only', async () => {
  const c = new pg.Client({ connectionString: db.appUrl });
  await c.connect();
  try {
    await c.query("insert into form_submissions (form_type, data) values ('hotel', '{}')");
    await c.query('select * from form_submissions');
    await c.query('update form_submissions set email_sent = true, email_error = null, attempts = attempts + 1');
    await assert.rejects(c.query("update form_submissions set data = '{}'"), { code: '42501' });
    await assert.rejects(c.query('delete from form_submissions'), { code: '42501' });
    await assert.rejects(c.query('truncate form_submissions'), { code: '42501' });
    await assert.rejects(c.query('create table x (a int)'), { code: '42501' });
    await assert.rejects(c.query('select * from schema_migrations'), { code: '42501' });
  } finally { await c.end(); }
});

test('typos and invalid requests do not burn the rate budget', () => withApp({ config: { rateMax: 2 } }, async (app) => {
  const h = { origin: ORIGIN, 'cf-connecting-ip': '9.9.9.9' };
  for (let i = 0; i < 6; i++) assert.equal((await app.post({ formType: 'hotel', data: { hotelName: 'only name' } }, h)).status, 400);
  assert.equal((await app.call('POST', '/api/forms', { raw: '{bad', headers: h })).status, 400);
  assert.equal((await app.post({ formType: 'hotel', data: hotel }, h)).status, 200);
  assert.equal((await app.post({ formType: 'hotel', data: hotel }, h)).status, 200);
  assert.equal((await app.post({ formType: 'hotel', data: hotel }, h)).status, 429);
}));

test('a flood of invalid requests is still capped (10x the budget)', () => withApp({ config: { rateMax: 1 } }, async (app) => {
  const h = { origin: ORIGIN, 'cf-connecting-ip': '8.8.8.8' };
  let last;
  for (let i = 0; i < 11; i++) last = await app.post({ formType: 'nope', data: {} }, h);
  assert.equal(last.status, 429);
}));

test('CF-Connecting-IP that is not an IP is ignored (socket address is used)', () => withApp({ config: { rateMax: 2 } }, async (app) => {
  for (const v of ['junk-1', 'junk-2']) assert.equal((await app.post({ formType: 'hotel', data: hotel }, { origin: ORIGIN, 'cf-connecting-ip': v })).status, 200);
  assert.equal((await app.post({ formType: 'hotel', data: hotel }, { origin: ORIGIN, 'cf-connecting-ip': 'junk-3' })).status, 429);
  // IPv6 header is accepted as a client address
  assert.equal((await app.post({ formType: 'hotel', data: hotel }, { origin: ORIGIN, 'cf-connecting-ip': '2001:db8::1' })).status, 200);
}));

test('jsonb-safe input: NUL, control characters and lone surrogates are stored fine', () => withApp({}, async (app) => {
  const r = await app.post({ formType: 'hotel', data: { ...hotel, hotelName: 'Ho\u0000tel\u0001 X\ud800Y\udc00Z', message: 'line1\nline2\ttab' } });
  assert.equal(r.status, 200);
  const rows = await db.rows();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].data.hotelName, 'Hotel X\uFFFDY\uFFFDZ');
  assert.equal(rows[0].data.message, 'line1\nline2\ttab');
  assert.equal(rows[0].email_sent, true);
  assert.equal(app.resend.calls[0].body.subject, 'New Hotel Listing Request - Hotel X\uFFFDY\uFFFDZ');
}));

test('an emoji at the 5000 boundary is not cut in half', () => withApp({}, async (app) => {
  const message = 'a'.repeat(4999) + '\u{1F600}' + 'tail';
  const r = await app.post({ formType: 'hotel', data: { ...hotel, message } });
  assert.equal(r.status, 200);
  const stored = (await db.rows())[0].data.message;
  assert.equal(Array.from(stored).length, 5000);
  assert.ok(stored.endsWith('\u{1F600}'));
  assert.equal(stored, stored.toWellFormed());
  assert.equal((await db.rows())[0].email_sent, true);
}));
