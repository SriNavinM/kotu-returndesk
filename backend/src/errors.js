class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

function notFoundHandler(req, res) {
  sendError(res, 404, 'NOT_FOUND', 'Route not found');
}

// Express treats a middleware with 4 arguments as the error handler.
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof ApiError) {
    return sendError(res, err.status, err.code, err.message);
  }
  if (err.type === 'entity.parse.failed') {
    return sendError(res, 400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
  if (err.type === 'entity.too.large') {
    return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
  }
  if (err.expose && err.status >= 400 && err.status < 500) {
    return sendError(res, err.status, 'BAD_REQUEST', err.message);
  }

  console.error('[error]', req.method, req.originalUrl, err);
  return sendError(res, 500, 'INTERNAL_ERROR', 'Something went wrong');
}

module.exports = { ApiError, sendError, notFoundHandler, errorHandler };
