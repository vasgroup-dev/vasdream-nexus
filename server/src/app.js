import net from 'node:net';
import { insertSubmission, pingDb, recordEmailResult } from './db.js';
import { MAX_BODY_BYTES, buildPayload, honeypotFilled, isFormType, validate } from './forms.js';
import { createLimiter } from './ratelimit.js';
import { sendMail } from './mail.js';

const UA_MAX = 300;

class TooLarge extends Error {}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(req.headers['content-length'] || 0);
    if (declared > limit) return reject(new TooLarge());
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new TooLarge());
        req.pause();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

// config: { allowedOrigins, mailTo, mailFrom, resendApiKey, rateMax, rateWindowMs }
// fetchImpl is injectable so tests never reach the real Resend.
export function createApp({ pool, config, log, fetchImpl = fetch, limiter = createLimiter() }) {
  // Raw attempts (typos, junk) have a roomy cap; only requests that pass validation use the real budget.
  const rawMax = config.rateMax * 10;
  const allowed = new Set(config.allowedOrigins);

  function send(res, status, body, extra = {}) {
    const text = JSON.stringify(body);
    res.writeHead(status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Content-Length': Buffer.byteLength(text),
      ...extra,
    });
    res.end(text);
  }

  const clientIp = (req) => {
    const cf = req.headers['cf-connecting-ip'];
    const ip = typeof cf === 'string' && net.isIP(cf.trim()) ? cf.trim() : req.socket.remoteAddress || 'unknown';
    return ip.slice(0, 64);
  };

  async function postForm(req, res, cors) {
    const origin = req.headers.origin;
    if (origin && !allowed.has(origin)) return send(res, 403, { success: false, error: 'Forbidden' });

    const ip = clientIp(req);
    const tooMany = (rl) => send(res, 429, { success: false, error: 'Too many requests' }, { ...cors, 'Retry-After': String(rl.retryAfter) });
    const raw0 = limiter.consume([{ key: `raw:${ip}`, max: rawMax, windowMs: config.rateWindowMs }]);
    if (!raw0.ok) return tooMany(raw0);

    let raw;
    try {
      raw = await readBody(req, MAX_BODY_BYTES);
    } catch (err) {
      if (err instanceof TooLarge) {
        return send(res, 413, { success: false, error: 'Request too large' }, { ...cors, Connection: 'close' });
      }
      return send(res, 400, { success: false, error: 'Invalid request' }, cors);
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return send(res, 400, { success: false, error: 'Invalid JSON' }, cors);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return send(res, 400, { success: false, error: 'Invalid request' }, cors);
    }
    const { formType, data } = parsed;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return send(res, 400, { success: false, error: 'Invalid form data' }, cors);
    }
    // Honeypot: look like success, keep nothing.
    if (honeypotFilled(data)) return send(res, 200, { success: true }, cors);
    if (!isFormType(formType)) return send(res, 400, { success: false, error: 'Invalid form type' }, cors);
    const v = validate(formType, data);
    if (v.error) return send(res, 400, { success: false, error: v.error }, cors);

    const rl = limiter.consume([{ key: `ok:${ip}`, max: config.rateMax, windowMs: config.rateWindowMs }]);
    if (!rl.ok) return tooMany(rl);

    const userAgent = String(req.headers['user-agent'] || '').slice(0, UA_MAX) || null;
    let id;
    try {
      id = await insertSubmission(pool, { formType, data: v.fields, userAgent });
    } catch (err) {
      log.error({ msg: 'insert failed', formType, error: err.message });
      return send(res, 500, { success: false, error: 'Could not save the request' }, cors);
    }

    const payload = buildPayload(formType, v.fields, { from: config.mailFrom, to: config.mailTo });
    const mail = await sendMail(payload, { apiKey: config.resendApiKey, fetchImpl }).catch((e) => ({
      sent: false, error: `mail error: ${e.message}`,
    }));
    if (!mail.sent) log.error({ msg: 'email failed', id, formType, error: mail.error });
    try {
      await recordEmailResult(pool, id, { sent: mail.sent, error: mail.sent ? null : String(mail.error).slice(0, 500) });
    } catch (err) {
      log.error({ msg: 'could not record email result', id, error: err.message });
    }
    log.info({ msg: 'form saved', id, formType, emailSent: mail.sent });
    return send(res, 200, { success: true }, cors);
  }

  async function handler(req, res) {
    try {
      const url = new URL(req.url, 'http://x');
      const origin = req.headers.origin;
      const cors = origin && allowed.has(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};

      if (url.pathname === '/api/health') {
        if (req.method !== 'GET') return send(res, 405, { ok: false });
        const db = await pingDb(pool).then(() => true, () => false);
        return send(res, db ? 200 : 503, { ok: db, db, build: config.build || null });
      }
      if (url.pathname === '/api/forms') {
        if (req.method === 'OPTIONS') {
          if (origin && !allowed.has(origin)) return send(res, 403, { success: false, error: 'Forbidden' });
          res.writeHead(204, {
            ...cors,
            Vary: 'Origin',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Access-Control-Max-Age': '600',
          });
          return res.end();
        }
        if (req.method === 'POST') return await postForm(req, res, cors);
        return send(res, 405, { success: false, error: 'Method not allowed' }, { Allow: 'POST, OPTIONS' });
      }
      return send(res, 404, { success: false, error: 'Not found' });
    } catch (err) {
      log.error({ msg: 'unhandled', error: err.message });
      if (!res.headersSent) send(res, 500, { success: false, error: 'Internal error' });
      else res.end();
    }
  }

  return { handler };
}
