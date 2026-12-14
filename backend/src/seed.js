const bcrypt = require('bcryptjs');
const { pool } = require('./db');

const STAFF_USERS = [
  { email: 'support@kotu.test', password: 'Support@123', role: 'SUPPORT' },
  { email: 'warehouse@kotu.test', password: 'Warehouse@123', role: 'WAREHOUSE' },
  { email: 'admin@kotu.test', password: 'Admin@123', role: 'ADMIN' },
];

const BCRYPT_COST = 10;

async function seed() {
  for (const user of STAFF_USERS) {
    const existing = await pool.query('SELECT 1 FROM staff_users WHERE email = $1', [user.email]);
    if (existing.rowCount > 0) continue;

    const passwordHash = await bcrypt.hash(user.password, BCRYPT_COST);
    await pool.query(
      `INSERT INTO staff_users (email, password_hash, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (email) DO NOTHING`,
      [user.email, passwordHash, user.role]
    );
    console.log(`[seed] created staff user ${user.email} (${user.role})`);
  }
}

module.exports = { seed };
