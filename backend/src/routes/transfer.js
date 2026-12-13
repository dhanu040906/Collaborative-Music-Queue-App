const router = require('express').Router();
const { z } = require('zod');
const requireAuth = require('../middleware/auth');
const validate = require('../middleware/validate');
const c = require('../controllers/transferController');
const { HttpError } = require('../utils/httpError');

const transferSchema = z.object({
  sourcePlatform:   z.enum(['spotify', 'youtube']),
  sourcePlaylistId: z.string().min(1).max(200),
  destPlatform:     z.enum(['spotify', 'youtube']),
  destPlaylistName: z.string().trim().min(1).max(150),
});

// All transfer routes require authentication
router.use(requireAuth);
router.use((req, res, next) => {
  if (req.user.isGuest) return next(new HttpError(403, 'Guest accounts cannot link music services or transfer playlists', 'GUEST_ACCOUNT_RESTRICTED'));
  next();
});

router.get('/playlists',            c.listPlaylists);   // ?platform=spotify|youtube
router.get('/playlists/:id/tracks', c.previewTracks);   // ?platform=spotify|youtube
router.post('/',                    validate(transferSchema), c.startTransfer);
router.get('/jobs',                 c.listTransfers);
router.get('/jobs/:id',             c.getTransfer);

module.exports = router;
