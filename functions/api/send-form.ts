// Cloudflare Pages Function: POST /api/send-form
// Sends website form submissions by email through the Resend REST API.

interface Env {
  RESEND_API_KEY: string;
}

type Fields = Record<string, string>;

const MAX_BODY_BYTES = 20 * 1024;
const MAX_FIELD_LENGTH = 5000;
const RECIPIENT = 'project@vasgroup.net';
const SENDER = 'VasDream Website <forms@vasgroup.al>';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

// Required fields mirror the `required` inputs in the UI forms.
const FORMS: Record<string, { required: string[] }> = {
  'partner-agency': { required: ['companyName', 'contactName', 'email'] },
  'partner-api': { required: ['companyName', 'contactName', 'email'] },
  hotel: { required: ['hotelName', 'contactName', 'email', 'location'] },
};

const clean = (value: unknown): string => {
  if (typeof value === 'string') return value.trim().slice(0, MAX_FIELD_LENGTH);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
};

const row = (label: string, value: string, fallback?: string) =>
  `<p><strong>${label}:</strong> ${escapeHtml(value || fallback || '')}</p>`;

function buildEmail(formType: string, d: Fields): { subject: string; html: string } {
  if (formType === 'partner-agency' || formType === 'partner-api') {
    const agency = formType === 'partner-agency';
    return {
      subject: `New Partner Request (${agency ? 'Travel Agency' : 'API Integration'}) - ${d.companyName}`,
      html: `
        <h2>New ${agency ? 'Travel Agency' : 'API Integration'} Partner Request</h2>
        ${row('Company', d.companyName)}
        ${row('Contact', d.contactName)}
        ${row('Email', d.email)}
        ${row('Phone', d.phone, 'N/A')}
        ${row('Website', d.website, 'N/A')}
        ${row('Message', d.message, 'N/A')}
      `,
    };
  }
  return {
    subject: `New Hotel Listing Request - ${d.hotelName}`,
    html: `
        <h2>New Hotel Listing Request</h2>
        ${row('Hotel Name', d.hotelName)}
        ${row('Contact', d.contactName)}
        ${row('Email', d.email)}
        ${row('Phone', d.phone, 'N/A')}
        ${row('Location', d.location)}
        ${row('Rooms', d.rooms, 'N/A')}
      `,
  };
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  // Same-origin only: browsers send Origin on cross-site POSTs; reject if it differs.
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) {
    return json({ success: false, error: 'Forbidden' }, 403);
  }

  const declared = Number(request.headers.get('Content-Length') || 0);
  if (declared > MAX_BODY_BYTES) {
    return json({ success: false, error: 'Request too large' }, 413);
  }
  const raw = await request.text();
  if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
    return json({ success: false, error: 'Request too large' }, 413);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return json({ success: false, error: 'Invalid JSON' }, 400);
  }
  if (!parsed || typeof parsed !== 'object') {
    return json({ success: false, error: 'Invalid request' }, 400);
  }

  const { formType, data } = parsed as { formType?: unknown; data?: unknown };
  if (typeof formType !== 'string' || !Object.prototype.hasOwnProperty.call(FORMS, formType)) {
    return json({ success: false, error: 'Invalid form type' }, 400);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return json({ success: false, error: 'Invalid form data' }, 400);
  }

  const input = data as Record<string, unknown>;
  const fields: Fields = {};
  for (const key of ['companyName', 'hotelName', 'contactName', 'email', 'phone', 'website', 'message', 'location', 'rooms']) {
    fields[key] = clean(input[key]);
  }

  const missing = FORMS[formType].required.filter((k) => !fields[k]);
  if (missing.length) {
    return json({ success: false, error: `Missing required fields: ${missing.join(', ')}` }, 400);
  }

  if (!env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY is not configured');
    return json({ success: false, error: 'Email service is not configured' }, 500);
  }

  const { subject, html } = buildEmail(formType, fields);
  // Header-injection guard: subject must be a single line.
  const safeSubject = subject.replace(/[\r\n]+/g, ' ');

  const payload: Record<string, unknown> = {
    from: SENDER,
    to: [RECIPIENT],
    subject: safeSubject,
    html,
  };
  if (EMAIL_RE.test(fields.email)) payload.reply_to = fields.email;

  let res: Response;
  try {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    console.error('Resend request failed:', err instanceof Error ? err.message : 'unknown');
    return json({ success: false, error: 'Email service unreachable' }, 502);
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    console.error(`Resend rejected the email [${res.status}]: ${detail.slice(0, 300)}`);
    return json({ success: false, error: `Email send failed [${res.status}]` }, 502);
  }

  return json({ success: true }, 200);
};

// Anything other than POST is not supported (no CORS preflight handling on purpose).
export const onRequest: PagesFunction<Env> = async () =>
  json({ success: false, error: 'Method not allowed' }, 405);
