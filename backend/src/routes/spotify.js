const router = require('express').Router();
const { searchTracks, status } = require('../controllers/spotifyController');
const requireAuth = require('../middleware/auth');

router.get('/status', status);
router.get('/search', requireAuth, searchTracks);

module.exports = router;
