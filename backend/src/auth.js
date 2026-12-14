const jwt = require('jsonwebtoken');
const config = require('./config');
const { ApiError } = require('./errors');

const STAFF_ROLES = ['SUPPORT', 'WAREHOUSE', 'ADMIN'];
const ALL_ROLES = ['CUSTOMER', ...STAFF_ROLES];
const ISSUER = 'returndesk';

function sign(payload) {
  return jwt.sign(payload, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.tokenTtl,
    issuer: ISSUER,
  });
}

function signCustomerToken(phone) {
  return sign({ role: 'CUSTOMER', phone });
}

function signStaffToken(user) {
  return sign({ role: user.role, staff_id: user.id, email: user.email });
}

const unauthenticated = (message) => new ApiError(401, 'UNAUTHENTICATED', message);

function authenticate(req, res, next) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.get('authorization') || '');
  if (!match) return next(unauthenticated('Missing or malformed bearer token'));

  let payload;
  try {
    // Pinning the algorithm blocks "alg: none" tokens.
    payload = jwt.verify(match[1], config.jwtSecret, { algorithms: ['HS256'], issuer: ISSUER });
  } catch {
    return next(unauthenticated('Invalid or expired token'));
  }

  const validShape =
    ALL_ROLES.includes(payload.role) &&
    (payload.role === 'CUSTOMER'
      ? typeof payload.phone === 'string'
      : Number.isInteger(payload.staff_id));
  if (!validShape) return next(unauthenticated('Invalid token'));

  req.user = payload;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'You do not have permission to do this'));
    }
    next();
  };
}

module.exports = {
  STAFF_ROLES,
  signCustomerToken,
  signStaffToken,
  authenticate,
  requireRole,
};
