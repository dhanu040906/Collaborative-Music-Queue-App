const router = require('express').Router({ mergeParams: true });
const c = require('../controllers/queueController');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const schemas = require('../schemas');

router.get('/:id/queue',                requireAuth, c.getQueue);
router.post('/:id/queue',               requireAuth, validate(schemas.addSong), c.addSong);
router.delete('/:id/queue',             requireAuth, c.clearQueue);   // owner
router.delete('/:id/queue/:itemId',     requireAuth, c.removeSong);
router.patch('/:id/queue/:itemId/vote', requireAuth, validate(schemas.vote), c.vote);

module.exports = router;
