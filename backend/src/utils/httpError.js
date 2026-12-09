// Throw these from anywhere; errorHandler turns them into { error, code, details } JSON.
class HttpError extends Error {
  constructor(status, message, code, details) {
    super(message);
    this.status = status;
    this.code = code || defaultCode(status);
    this.details = details;
  }
}

function defaultCode(status) {
  return {
    400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND',
    409: 'CONFLICT', 429: 'RATE_LIMITED', 503: 'SERVICE_UNAVAILABLE',
  }[status] || 'INTERNAL_ERROR';
}

const badRequest = (msg, code, details) => new HttpError(400, msg, code, details);
const unauthorized = (msg = 'Authentication required', code) => new HttpError(401, msg, code);
const forbidden = (msg = 'Not allowed', code) => new HttpError(403, msg, code);
const notFound = (msg = 'Not found', code) => new HttpError(404, msg, code);
const conflict = (msg, code) => new HttpError(409, msg, code);

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict };
