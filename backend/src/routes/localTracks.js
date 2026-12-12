const router = require('express').Router();
const requireAuth = require('../middleware/auth');
const controller = require('../controllers/localTrackController');

router.get('/search', requireAuth, controller.search);

module.exports = router;
