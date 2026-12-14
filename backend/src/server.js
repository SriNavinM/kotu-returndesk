const { createApp } = require('./app');
const { pool } = require('./db');
const { migrate } = require('./migrate');
const { seed } = require('./seed');

const PORT = Number(process.env.PORT || 8000);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// In Docker the API can start before Postgres is ready, so retry instead of crashing.
async function waitForDatabase(attempts = 30) {
  for (let i = 1; i <= attempts; i++) {
    try {
      await pool.query('SELECT 1');
      return;
    } catch (err) {
      console.log(`[startup] database not ready (${i}/${attempts}): ${err.message}`);
      await sleep(1000);
    }
  }
  throw new Error('database did not become ready in time');
}

async function main() {
  await waitForDatabase();
  await migrate();
  await seed();

  const app = createApp();
  const server = app.listen(PORT, (err) => {
    if (err) {
      console.error('[startup] could not listen:', err.message);
      process.exit(1);
    }
    console.log(`[startup] ReturnDesk API listening on port ${PORT}`);
  });

  const shutdown = () => {
    console.log('[shutdown] closing server');
    server.close(() => pool.end().then(() => process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[startup] failed:', err);
  process.exit(1);
});
