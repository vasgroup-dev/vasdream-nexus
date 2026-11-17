// Validation and email content for the three website forms (ported from the old Cloudflare Pages handler).
export const MAX_FIELD_LENGTH = 5000;
export const MAX_BODY_BYTES = 20 * 1024;
const FIELD_KEYS = ['companyName', 'hotelName', 'contactName', 'email', 'phone', 'website', 'message', 'location', 'rooms'];
const EMAIL_RE = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;

// Required fields mirror the `required` inputs in the UI forms.
const FORMS = {
  'partner-agency': { required: ['companyName', 'contactName', 'email'] },
  'partner-api': { required: ['companyName', 'contactName', 'email'] },
  hotel: { required: ['hotelName', 'contactName', 'email', 'location'] },
};

export const isFormType = (v) => typeof v === 'string' && Object.prototype.hasOwnProperty.call(FORMS, v);

export const escapeHtml = (value) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

// C0 control characters other than tab, newline and carriage return (NUL breaks jsonb and text columns).
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

// Safe for jsonb: no control characters, cut by code points (never inside an emoji), well-formed UTF-16.
export const sanitize = (text) => {
  const noCtl = text.replace(CONTROL_RE, '').toWellFormed().trim();
  const points = Array.from(noCtl);
  return (points.length > MAX_FIELD_LENGTH ? points.slice(0, MAX_FIELD_LENGTH).join('') : noCtl).trim();
};

const clean = (value) => {
  if (typeof value === 'string') return sanitize(value);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
};

// True when the hidden honeypot field holds anything.
export function honeypotFilled(input) {
  const v = input.hp;
  if (v === undefined || v === null || v === false) return false;
  if (typeof v === 'string') return v.trim() !== '';
  return true;
}

// Returns { fields } with only the known, cleaned, non-empty fields, or { error }.
export function validate(formType, input) {
  const all = {};
  for (const key of FIELD_KEYS) all[key] = clean(input[key]);
  const missing = FORMS[formType].required.filter((k) => !all[k]);
  if (missing.length) return { error: `Missing required fields: ${missing.join(', ')}` };
  const fields = {};
  for (const key of FIELD_KEYS) if (all[key]) fields[key] = all[key];
  return { fields };
}

const row = (label, value, fallback) =>
  `<p><strong>${label}:</strong> ${escapeHtml(value || fallback || '')}</p>`;

export function buildEmail(formType, d) {
  const f = (k) => d[k] || '';
  if (formType === 'partner-agency' || formType === 'partner-api') {
    const agency = formType === 'partner-agency';
    return {
      subject: `New Partner Request (${agency ? 'Travel Agency' : 'API Integration'}) - ${f('companyName')}`,
      html: `
        <h2>New ${agency ? 'Travel Agency' : 'API Integration'} Partner Request</h2>
        ${row('Company', f('companyName'))}
        ${row('Contact', f('contactName'))}
        ${row('Email', f('email'))}
        ${row('Phone', f('phone'), 'N/A')}
        ${row('Website', f('website'), 'N/A')}
        ${row('Message', f('message'), 'N/A')}
      `,
    };
  }
  return {
    subject: `New Hotel Listing Request - ${f('hotelName')}`,
    html: `
        <h2>New Hotel Listing Request</h2>
        ${row('Hotel Name', f('hotelName'))}
        ${row('Contact', f('contactName'))}
        ${row('Email', f('email'))}
        ${row('Phone', f('phone'), 'N/A')}
        ${row('Location', f('location'))}
        ${row('Rooms', f('rooms'), 'N/A')}
      `,
  };
}

// Full Resend payload: single-line subject (header-injection guard), reply_to only for a valid-looking address.
export function buildPayload(formType, fields, { from, to }) {
  const { subject, html } = buildEmail(formType, fields);
  const payload = { from, to: [to], subject: subject.replace(/[\r\n]+/g, ' '), html };
  if (fields.email && EMAIL_RE.test(fields.email)) payload.reply_to = fields.email;
  return payload;
}
