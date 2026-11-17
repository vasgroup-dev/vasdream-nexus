import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createPool } from './db.js';
import { createLogger } from './log.js';
import { createLimiter } from './ratelimit.js';
import { migrate } from './migrate.js';

export async function start(env = process.env) {
  const config = loadConfig(env);
  const log = createLogger(config.logLevel);

  if (config.migrateOnStart) {
    const applied = await migrate({ url: config.migrationUrl, appRole: config.appRole });
    log.info({ msg: 'migrations', applied });
  }
  if (!config.resendApiKey) {
    log.warn({ msg: 'RESEND_API_KEY is not set: submissions are saved but no email is sent' });
  }

  const pool = createPool(config.databaseUrl);
  const app = createApp({ pool, config, log, limiter: createLimiter() });

  const server = http.createServer(app.handler);
  server.requestTimeout = 30 * 1000;
  server.keepAliveTimeout = 65 * 1000;
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, config.host, resolve);
  });
  log.info({ msg: 'listening', host: config.host, port: server.address().port, origins: config.allowedOrigins });

  const stop = async () => {
    server.close();
    await pool.end().catch(() => {});
    process.exit(0);
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  return { server, pool };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start().catch((err) => {
    console.error(`Could not start: ${err.message}`);
    process.exit(1);
  });
}
