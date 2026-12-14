const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const config = require('../config');
const { pool, withTransaction } = require('../db');
const { ApiError } = require('../errors');
const { signCustomerToken, signStaffToken } = require('../auth');
const { normalizeIndianMobile } = require('../lib/phone');

const router = express.Router();

const TEST_OTP = '123456';
const OTP_TTL_MINUTES = 5;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_REQUESTS_PER_10_MIN = 5;

// Used for unknown emails, so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const validationError = (message) => new ApiError(422, 'VALIDATION_ERROR', message);
const invalidOtp = () => new ApiError(401, 'INVALID_OTP', 'The OTP is incorrect or has expired');

const hashOtp = (phone, code) => crypto.createHash('sha256').update(`${phone}:${code}`).digest('hex');

function phoneFromBody(body) {
  if (body?.phone === undefined || body?.phone === null) throw validationError('phone is required');
  const phone = normalizeIndianMobile(body.phone);
  if (!phone) throw new ApiError(422, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number');
  return phone;
}

router.post('/otp/request', async (req, res) => {
  const phone = phoneFromBody(req.body);

  if (!config.isTest) {
    const { rows } = await pool.query(
      `SELECT count(*)::int AS n FROM otp_codes
       WHERE phone = $1 AND created_at > now() - interval '10 minutes'`,
      [phone]
    );
    if (rows[0].n >= OTP_MAX_REQUESTS_PER_10_MIN) {
      throw new ApiError(429, 'TOO_MANY_REQUESTS', 'Too many OTP requests. Try again in a few minutes.');
    }
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await pool.query(
      `INSERT INTO otp_codes (phone, code_hash, expires_at)
       VALUES ($1, $2, now() + make_interval(mins => $3))`,
      [phone, hashOtp(phone, code), OTP_TTL_MINUTES]
    );
    // No SMS provider yet: print the code in local development.
    if (config.appEnv === 'development') console.log(`[otp] ${phone}: ${code}`);
  }

  res.json({ sent: true });
});

router.post('/otp/verify', async (req, res) => {
  const phone = phoneFromBody(req.body);
  const otp = req.body.otp;
  if (typeof otp !== 'string' && typeof otp !== 'number') throw validationError('otp is required');
  const code = String(otp).trim();

  if (config.isTest) {
    if (code !== TEST_OTP) throw invalidOtp();
    return res.json({ token: signCustomerToken(phone) });
  }

  // Return instead of throwing, so the failed-attempt count is committed.
  const ok = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT id, code_hash, attempts FROM otp_codes
       WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now()
       ORDER BY created_at DESC LIMIT 1
       FOR UPDATE`,
      [phone]
    );
    const row = rows[0];
    if (!row || row.attempts >= OTP_MAX_ATTEMPTS) return false;

    const given = Buffer.from(hashOtp(phone, code));
    const expected = Buffer.from(row.code_hash);
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
      await client.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [row.id]);
      return false;
    }
    await client.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [row.id]);
    return true;
  });

  if (!ok) throw invalidOtp();
  res.json({ token: signCustomerToken(phone) });
});

router.post('/staff/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    throw validationError('email and password are required');
  }

  const { rows } = await pool.query(
    'SELECT id, email, password_hash, role FROM staff_users WHERE email = $1',
    [email.trim().toLowerCase()]
  );
  const user = rows[0];
  const passwordOk = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
  if (!user || !passwordOk) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Wrong email or password');
  }

  res.json({ token: signStaffToken(user), role: user.role });
});

module.exports = router;
