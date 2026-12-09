const router = require('express').Router();
const { myRooms } = require('../controllers/roomController');
const requireAuth = require('../middleware/auth');

// Room history: rooms you created or joined
router.get('/me/rooms', requireAuth, myRooms);

module.exports = router;
