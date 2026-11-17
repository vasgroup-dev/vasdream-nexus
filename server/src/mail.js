// Sends one email through the Resend REST API. Returns { sent: true } or { sent: false, error }.
// The API key is only ever put in the Authorization header, never in a message or log.
export async function sendMail(payload, { apiKey, fetchImpl = fetch, timeoutMs = 10000 }) {
  if (!apiKey) return { sent: false, error: 'RESEND_API_KEY is not configured' };
  let res;
  try {
    res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    return { sent: false, error: `Resend unreachable: ${err instanceof Error ? err.name : 'unknown'}` };
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    return { sent: false, error: `Resend rejected the email [${res.status}]: ${detail.slice(0, 300)}` };
  }
  return { sent: true };
}
