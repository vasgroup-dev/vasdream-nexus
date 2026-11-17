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

// Records one send attempt (attempts counts every try, the first one included).
export async function recordEmailResult(pool, id, { sent, error }) {
  await pool.query(
    'update form_submissions set email_sent = $2, email_error = $3, attempts = attempts + 1 where id = $1',
    [id, sent, error],
  );
}

export async function findUnsent(pool, { minAgeSeconds, maxAttempts, limit = 20 }) {
  const r = await pool.query(
    `select id, form_type, data from form_submissions
      where email_sent = false and attempts < $2 and received_at < now() - make_interval(secs => $1)
      order by id limit $3`,
    [minAgeSeconds, maxAttempts, limit],
  );
  return r.rows;
}

export async function pingDb(pool) {
  await pool.query('select 1');
}
