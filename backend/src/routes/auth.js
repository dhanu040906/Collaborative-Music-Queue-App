const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/authController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const schemas = require('../schemas');

// Slow down password guessing
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });

router.post('/guest',    validate(schemas.guest), c.guestLogin);
router.post('/register', loginLimiter, validate(schemas.register), c.register);
router.post('/login',    loginLimiter, validate(schemas.login), c.login);
router.get('/me',        requireAuth, c.getMe);

// Spotify OAuth
router.get('/spotify',          c.spotifyConnect);
router.get('/spotify/callback', c.spotifyCallback);

// YouTube OAuth
router.get('/youtube',          c.youtubeConnect);
router.get('/youtube/callback', c.youtubeCallback);

router.delete('/disconnect/:platform', requireAuth, c.disconnectPlatform);

module.exports = router;
