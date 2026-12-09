const config = require('../config');

// Every error response has the shape { error, code, details? }.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || err.statusCode || 500;
  let code = err.code && typeof err.code === 'string' ? err.code : undefined;
  let message = err.message || 'Internal Server Error';
  let details = err.details;

  if (err.isAxiosError) {                       // upstream API failure (Spotify/Google)
    const upstream = err.response?.status;
    console.error('[UPSTREAM]', err.config?.method?.toUpperCase(), err.config?.url, upstream, JSON.stringify(err.response?.data)?.slice(0, 300));
    status = upstream === 429 ? 429 : 502;
    code = upstream === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR';
    message = upstream === 429
      ? 'The music service is rate limiting us, try again shortly'
      : `The music service request failed${upstream ? ` (${upstream})` : ''}. Check the server's API credentials.`;
  } else if (err.name === 'CastError') {             // malformed MongoDB id
    status = 404; code = 'NOT_FOUND'; message = 'Not found';
  } else if (err.name === 'ValidationError') { // mongoose schema validation
    status = 400; code = 'VALIDATION_FAILED';
    details = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    message = 'Validation failed';
  } else if (err.code === 11000) {             // duplicate key
    status = 409; code = 'CONFLICT'; message = 'Already exists';
  }

  // (Axios errors are logged above without their config: it contains API credentials.)
  if (status >= 500 && !err.isAxiosError) {
    console.error('[ERROR]', req.method, req.originalUrl, err);
    if (config.isProd) message = 'Internal Server Error';
  }
  res.status(status).json({ error: message, code: code || 'ERROR', ...(details ? { details } : {}) });
}

module.exports = errorHandler;
