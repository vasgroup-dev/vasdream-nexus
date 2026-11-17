import { readFileSync } from 'node:fs';

// The deploy writes the commit sha into .build next to package.json; /api/health shows it.
function readBuild() {
  try { return readFileSync(new URL('../.build', import.meta.url), 'utf8').trim(); } catch { return ''; }
}

// Reads and checks the environment. Throws a readable error instead of starting half-configured.
function int(value, fallback, name, { min = 0, max = 65535 } = {}) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new Error(`${name} must be a whole number, got "${value}"`);
  return n;
}

const list = (text) => (text || '').split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);

export function loadConfig(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const config = {
    production,
    port: int(env.PORT, 3980, 'PORT'),
    host: env.HOST || '0.0.0.0',
    databaseUrl: env.DATABASE_URL || '',
    migrationUrl: env.MIGRATION_DATABASE_URL || '',
    appRole: env.DB_APP_ROLE || 'vasdream_site_app',
    migrateOnStart: env.MIGRATE_ON_START === '1',
    resendApiKey: (env.RESEND_API_KEY || '').trim(),
    mailTo: (env.MAIL_TO || 'project@vasgroup.net').trim(),
    mailFrom: (env.MAIL_FROM || 'VasDream Website <forms@vasgroup.al>').trim(),
    allowedOrigins: list(env.ALLOWED_ORIGINS === undefined ? 'https://www.vasdream.com,https://vasdream.com' : env.ALLOWED_ORIGINS),
    rateMax: int(env.RATE_LIMIT_MAX, 20, 'RATE_LIMIT_MAX', { min: 1, max: 100000 }),
    rateWindowMs: int(env.RATE_LIMIT_WINDOW_MINUTES, 10, 'RATE_LIMIT_WINDOW_MINUTES', { min: 1, max: 1440 }) * 60 * 1000,
    retryMaxAttempts: int(env.MAIL_RETRY_MAX_ATTEMPTS, 5, 'MAIL_RETRY_MAX_ATTEMPTS', { min: 1, max: 100 }),
    retryIntervalMs: int(env.MAIL_RETRY_INTERVAL_MINUTES, 5, 'MAIL_RETRY_INTERVAL_MINUTES', { min: 1, max: 1440 }) * 60 * 1000,
    build: (env.BUILD_ID || readBuild()).trim(),
    logLevel: env.LOG_LEVEL || 'info',
  };
  if (production && !config.resendApiKey) {
    throw new Error('In production RESEND_API_KEY must be set; refusing to start (leads would be saved but never emailed).');
  }
  if (!config.databaseUrl) throw new Error('DATABASE_URL is not set');
  if (config.migrateOnStart && !config.migrationUrl) {
    throw new Error('MIGRATION_DATABASE_URL is required for MIGRATE_ON_START=1');
  }
  return config;
}
