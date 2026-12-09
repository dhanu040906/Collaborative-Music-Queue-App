const config = require('../config');
const spotify = require('../services/spotifyService');

// GET /api/spotify/search?q=
// Uses the real Spotify catalogue when credentials are set, the mock library otherwise.
exports.searchTracks = async (req, res) => {
  const q = String(req.query.q || '').slice(0, 100);
  res.json(await spotify.searchTracks(q));
};

// GET /api/spotify/status — lets the frontend show "demo mode" when Spotify isn't configured
exports.status = (req, res) => {
  res.json({ spotify: config.spotify.enabled, youtube: config.google.enabled });
};
