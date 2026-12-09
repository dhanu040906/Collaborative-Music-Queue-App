const jwt = require('jsonwebtoken');
const config = require('../config');

const signUserToken = (userId) => jwt.sign({ userId }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

// Short-lived signed "state" for OAuth redirects (CSRF protection, no server storage needed).
const signState = (payload) => jwt.sign({ ...payload, purpose: 'oauth_state' }, config.jwtSecret, { expiresIn: '10m' });

function verifyState(state) {
  const data = jwt.verify(state, config.jwtSecret);
  if (data.purpose !== 'oauth_state') throw new Error('Invalid state');
  return data;
}

const verifyUserToken = (token) => jwt.verify(token, config.jwtSecret);

module.exports = { signUserToken, verifyUserToken, signState, verifyState };
