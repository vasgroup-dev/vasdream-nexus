import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
export const MIGRATIONS_DIR = path.join(here, '..', 'migrations');
const MIGRATION_LOCK = 7236101;

// Applies every migrations/NNNN_*.sql not yet recorded, in order, each in its own transaction.
// Safe to re-run; two runners at once wait for each other.
export async function migrate({ url, appRole = 'vasdream_site_app', dir = MIGRATIONS_DIR, log = () => {} }) {
  const files = (await readdir(dir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const applied = [];
  try {
    await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK]);
    await client.query(`create table if not exists schema_migrations (
      name text primary key, checksum text not null, applied_at timestamptz not null default now())`);
    const done = new Map((await client.query('select name, checksum from schema_migrations')).rows
      .map((r) => [r.name, r.checksum]));
    for (const file of files) {
      const sql = await readFile(path.join(dir, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      if (done.has(file)) {
        if (done.get(file) !== checksum) throw new Error(`Migration ${file} was changed after it was applied`);
        continue;
      }
      try {
        await client.query('begin');
        await client.query("select set_config('app.app_role', $1, true)", [appRole]);
        await client.query(sql);
        await client.query('insert into schema_migrations (name, checksum) values ($1, $2)', [file, checksum]);
        await client.query('commit');
      } catch (err) {
        await client.query('rollback').catch(() => {});
        err.message = `Migration ${file} failed: ${err.message}`;
        throw err;
      }
      applied.push(file);
      log(`applied ${file}`);
    }
  } finally {
    await client.end();
  }
  return applied;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) {
    console.error('MIGRATION_DATABASE_URL is not set');
    process.exit(1);
  }
  migrate({ url, appRole: process.env.DB_APP_ROLE || 'vasdream_site_app', log: (m) => console.log(m) })
    .then((a) => console.log(a.length ? `done, ${a.length} applied` : 'nothing to apply'))
    .catch((e) => {
      console.error(e.message);
      process.exit(1);
    });
}
