/**
 * transferController.js
 *
 * REST handlers for the cross-platform playlist transfer feature.
 */

const transferService = require('../services/transferService');
const { HttpError } = require('../utils/httpError');

const PLATFORMS = ['spotify', 'youtube'];

function requirePlatform(req, platform) {
  if (!PLATFORMS.includes(platform)) {
    throw new HttpError(400, 'platform must be "spotify" or "youtube"', 'BAD_PLATFORM');
  }
  if (!req.user.hasPlatform(platform)) {
    throw new HttpError(403, `${platform} is not connected. Visit /profile to connect.`, 'PLATFORM_NOT_CONNECTED');
  }
}

// GET /api/transfer/playlists?platform=spotify|youtube
exports.listPlaylists = async (req, res) => {
  const { platform } = req.query;
  requirePlatform(req, platform);
  const playlists = await transferService.getUserPlaylists(req.user, platform);
  res.json({ platform, playlists });
};

// GET /api/transfer/playlists/:id/tracks?platform=spotify|youtube
exports.previewTracks = async (req, res) => {
  const { platform } = req.query;
  requirePlatform(req, platform);
  const tracks = await transferService.getPlaylistTracks(req.user, platform, req.params.id);
  res.json({ platform, playlistId: req.params.id, tracks, count: tracks.length });
};

// POST /api/transfer  → 202 { id, status: 'pending', … }
exports.startTransfer = async (req, res) => {
  const { sourcePlatform, destPlatform } = req.body;
  requirePlatform(req, sourcePlatform);
  requirePlatform(req, destPlatform);
  res.status(202).json(await transferService.startTransfer(req.user, req.body));
};

// GET /api/transfer/jobs  → your 10 most recent transfers
exports.listTransfers = async (req, res) => {
  res.json(await transferService.listTransfers(req.user));
};

// GET /api/transfer/jobs/:id  → progress / result of one transfer
exports.getTransfer = async (req, res) => {
  res.json(await transferService.getTransfer(req.user, req.params.id));
};
