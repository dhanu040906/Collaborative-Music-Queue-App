const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const c = require('../controllers/roomController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const schemas = require('../schemas');

// Stop brute-forcing room passwords
const joinLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });

router.post('/',                   requireAuth, validate(schemas.createRoom), c.createRoom);
router.get('/code/:joinCode',      requireAuth, c.getRoomByJoinCode);
router.get('/:id',                 requireAuth, c.getRoomById);
router.post('/:id/join',           requireAuth, joinLimiter, validate(schemas.joinRoom), c.joinRoom);
router.delete('/:id',              requireAuth, c.deleteRoom);          // owner (checked in service)
router.post('/:id/next',           requireAuth, c.playNext);            // owner
router.post('/:id/skip',           requireAuth, c.skip);                // owner
router.post('/:id/kick/:userId',   requireAuth, c.kick);                // owner
router.get('/:id/analytics',       requireAuth, c.analytics);
router.post('/:id/export',         requireAuth, validate(schemas.exportRoom), c.exportToSpotify);

module.exports = router;
