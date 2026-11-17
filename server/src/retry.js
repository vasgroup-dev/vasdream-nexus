import { findUnsent, recordEmailResult } from './db.js';
import { buildPayload } from './forms.js';
import { sendMail } from './mail.js';

// Resends rows whose email failed: older than minAgeSeconds (so an in-flight first attempt is left alone)
// and with fewer than maxAttempts tries. Returns how many were sent. Never throws.
export async function retryUnsent({ pool, config, log, fetchImpl = fetch, minAgeSeconds = 60 }) {
  if (!config.resendApiKey) return 0;
  let sentCount = 0;
  try {
    const rows = await findUnsent(pool, { minAgeSeconds, maxAttempts: config.retryMaxAttempts });
    for (const row of rows) {
      const payload = buildPayload(row.form_type, row.data, { from: config.mailFrom, to: config.mailTo });
      const mail = await sendMail(payload, { apiKey: config.resendApiKey, fetchImpl });
      await recordEmailResult(pool, row.id, { sent: mail.sent, error: mail.sent ? null : String(mail.error).slice(0, 500) });
      if (mail.sent) sentCount += 1;
      else log.warn({ msg: 'email retry failed', id: row.id, error: mail.error });
    }
    if (rows.length) log.info({ msg: 'email retry', tried: rows.length, sent: sentCount });
  } catch (err) {
    log.error({ msg: 'email retry error', error: err.message });
  }
  return sentCount;
}

// Runs retryUnsent on a timer; one run at a time. Returns a stop function.
export function startRetryLoop(opts) {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try { await retryUnsent(opts); } finally { running = false; }
  }, opts.config.retryIntervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
