import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createTestDb } from './helpers.js';

let db;
before(async () => { db = await createTestDb(); });
after(async () => { await db.drop(); });

test('migrations are idempotent', async () => {
  assert.deepEqual(await db.migrate(), []);
  const r = await db.ownerQuery('select name from schema_migrations');
  assert.deepEqual(r.rows.map((x) => x.name), ['0001_form_submissions.sql', '0002_email_attempts.sql']);
});
