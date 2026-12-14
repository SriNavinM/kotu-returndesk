const { Pool, types } = require('pg');

// pg returns BIGINT (type 20) as a string. Our ids and paise amounts fit safely in a JS number.
types.setTypeParser(20, (value) => {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) {
    throw new Error(`BIGINT ${value} is too large for a JavaScript number`);
  }
  return n;
});

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL || 'postgres://returndesk:returndesk@localhost:5432/returndesk',
  max: 10,
});

pool.on('error', (err) => {
  console.error('[db] idle client error:', err.message);
});

async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, withTransaction };
