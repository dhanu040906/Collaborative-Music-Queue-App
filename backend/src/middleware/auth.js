const User = require('../models/User');
const { verifyUserToken } = require('../utils/jwt');

async function requireAuth(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided', code: 'UNAUTHORIZED' });
  }
  let payload;
  try {
    payload = verifyUserToken(auth.slice(7));
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token', code: 'UNAUTHORIZED' });
  }
  try {
    const user = await User.findById(payload.userId);
    if (!user) return res.status(401).json({ error: 'User not found', code: 'UNAUTHORIZED' });
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = requireAuth;
