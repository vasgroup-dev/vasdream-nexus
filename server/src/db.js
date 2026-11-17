import pg from 'pg';

// bigint ids come back as numbers; they stay far below 2^53.
pg.types.setTypeParser(20, (v) => Number(v));

export function createPool(connectionString, opts = {}) {
  const pool = new pg.Pool({
    connectionString,
    max: opts.max ?? 5,
    statement_timeout: opts.statementTimeoutMs ?? 10000,
    connectionTimeoutMillis: opts.connectTimeoutMs ?? 5000,
    idleTimeoutMillis: 30000,
  });
  // An idle client dropping must not crash the process.
  pool.on('error', () => {});
  return pool;
}

export async function insertSubmission(pool, { formType, data, userAgent }) {
  const r = await pool.query(
    'insert into form_submissions (form_type, data, user_agent) values ($1, $2::jsonb, $3) returning id',
    [formType, JSON.stringify(data), userAgent],
  );
  return r.rows[0].id;
}

export async function recordEmailResult(pool, id, { sent, error }) {
  await pool.query('update form_submissions set email_sent = $2, email_error = $3 where id = $1', [id, sent, error]);
}

export async function pingDb(pool) {
  await pool.query('select 1');
}
