/**
 * spotifyService.js — one place for every Spotify Web API call.
 *
 *  - App token (Client Credentials flow) for search, so guests don't need a
 *    Spotify account and don't count against Development Mode's 5-user limit.
 *  - User tokens (Authorization Code flow) for anything touching a user's
 *    library: auto-refresh on expiry or 401, persisted to MongoDB.
 *  - 429 handling with Retry-After / exponential backoff (1s, 2s, 4s).
 *  - Search results cached for 5 minutes.
 *
 * Endpoints follow the February 2026 Web API changes:
 *   /playlists/{id}/items (not /tracks), search limit max 10.
 */
const axios = require('axios');
const config = require('../config');
const User = require('../models/User');
const { cacheGet, cacheSet } = require('./cache');
const MOCK_TRACKS = require('./mockTracks');
const { HttpError } = require('../utils/httpError');

const API = 'https://api.spotify.com/v1';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const MAX_RETRIES = 3;
const SEARCH_TTL = 5 * 60;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function ensureEnabled() {
  if (!config.spotify.enabled) {
    throw new HttpError(503, 'Spotify is not configured on the server (missing SPOTIFY_CLIENT_ID / SECRET)', 'SPOTIFY_NOT_CONFIGURED');
  }
}

const basicAuth = () =>
  'Basic ' + Buffer.from(`${config.spotify.clientId}:${config.spotify.clientSecret}`).toString('base64');

async function tokenRequest(params) {
  const { data } = await axios.post(TOKEN_URL, new URLSearchParams(params).toString(), {
    headers: { Authorization: basicAuth(), 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  return data;
}

// ─── Low-level request with 429 retry ─────────────────────────────────────────
async function request(token, { method = 'GET', url, params, data }) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await axios({
        method, params, data,
        url: url.startsWith('http') ? url : API + url,
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.data;
    } catch (err) {
      const status = err.response?.status;
      if (status === 429 && attempt < MAX_RETRIES) {
        const retryAfter = Number(err.response.headers['retry-after']);
        await sleep(retryAfter ? retryAfter * 1000 : 1000 * 2 ** attempt);
        continue;
      }
      if (status === 401) err.code = 'TOKEN_EXPIRED';
      if (status === 429) err.code = 'RATE_LIMITED';
      throw err;
    }
  }
}

// ─── App token (Client Credentials) ───────────────────────────────────────────
let appToken = null; // { token, expiresAt }

async function getAppToken() {
  ensureEnabled();
  if (appToken && appToken.expiresAt > Date.now() + 60_000) return appToken.token;
  const data = await tokenRequest({ grant_type: 'client_credentials' });
  appToken = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return appToken.token;
}

// ─── User tokens ──────────────────────────────────────────────────────────────
async function exchangeCode(code) {
  ensureEnabled();
  return tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: config.spotify.redirectUri });
}

async function refreshUserToken(user) {
  const p = user.connectedPlatforms?.spotify;
  if (!p?.refreshToken) throw new HttpError(401, 'Spotify session expired, please reconnect Spotify', 'SPOTIFY_RECONNECT');
  let data;
  try {
    data = await tokenRequest({ grant_type: 'refresh_token', refresh_token: p.refreshToken });
  } catch {
    throw new HttpError(401, 'Spotify session expired, please reconnect Spotify', 'SPOTIFY_RECONNECT');
  }
  const update = {
    'connectedPlatforms.spotify.accessToken': data.access_token,
    'connectedPlatforms.spotify.expiresAt': new Date(Date.now() + data.expires_in * 1000),
  };
  if (data.refresh_token) update['connectedPlatforms.spotify.refreshToken'] = data.refresh_token;
  await User.findByIdAndUpdate(user._id, update);
  p.accessToken = data.access_token;
  p.expiresAt = update['connectedPlatforms.spotify.expiresAt'];
  if (data.refresh_token) p.refreshToken = data.refresh_token;
  return data.access_token;
}

/** Make a request as the user; refreshes the token when expired or on a 401. */
async function userRequest(user, opts) {
  ensureEnabled();
  const p = user.connectedPlatforms?.spotify;
  if (!p?.accessToken) throw new HttpError(403, 'Connect your Spotify account first', 'PLATFORM_NOT_CONNECTED');
  let token = p.accessToken;
  if (p.expiresAt && new Date(p.expiresAt).getTime() < Date.now() + 30_000) token = await refreshUserToken(user);
  try {
    return await request(token, opts);
  } catch (err) {
    if (err.code !== 'TOKEN_EXPIRED') throw err;
    return request(await refreshUserToken(user), opts);
  }
}

// ─── Features ─────────────────────────────────────────────────────────────────
const mapTrack = (t) => ({
  spotifyTrackId: t.id,
  title: t.name,
  artist: t.artists.map((a) => a.name).join(', '),
  albumArt: t.album?.images?.[0]?.url || '',
  durationMs: t.duration_ms,
  artistIds: t.artists.map((a) => a.id),
});

function mockSearch(q) {
  return MOCK_TRACKS
    .filter((t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q))
    .slice(0, 10)
    .map((t) => ({ spotifyTrackId: t.id, title: t.title, artist: t.artist, albumArt: t.albumArt, durationMs: t.durationMs }));
}

/** Search tracks. Uses the mock library when Spotify isn't configured. */
async function searchTracks(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  if (!config.spotify.enabled) return mockSearch(q);

  const key = `search:${q}`;
  const cached = await cacheGet(key);
  if (cached) return cached;

  const data = await request(await getAppToken(), {
    url: '/search', params: { q, type: 'track', limit: 10 },
  });
  const tracks = (data.tracks?.items || []).filter(Boolean).map(mapTrack);
  await cacheSet(key, tracks, SEARCH_TTL);
  return tracks;
}

const getProfile = (accessToken) => request(accessToken, { url: '/me' });

/**
 * Genre counts for a list of Spotify track IDs (genres live on artists).
 * Returns {} if Spotify isn't configured or the endpoint is unavailable to this app.
 */
async function getGenreCounts(trackIds) {
  const real = trackIds.filter((id) => !id.startsWith('mock_'));
  if (!config.spotify.enabled || !real.length) return {};
  const key = `genres:${[...real].sort().join(',')}`;
  const cached = await cacheGet(key);
  if (cached) return cached;
  try {
    const token = await getAppToken();
    const artistIds = new Set();
    for (const id of real) {
      const t = await request(token, { url: `/tracks/${id}` });
      t.artists.forEach((a) => artistIds.add(a.id));
    }
    const counts = {};
    for (const id of artistIds) {
      const a = await request(token, { url: `/artists/${id}` });
      (a.genres || []).forEach((g) => { counts[g] = (counts[g] || 0) + 1; });
    }
    await cacheSet(key, counts, 24 * 60 * 60);
    return counts;
  } catch (err) {
    console.warn('Genre lookup unavailable:', err.response?.status || err.message);
    return {};
  }
}

/** Create a playlist for the user. Tries the 2026 /me/playlists route, then the legacy one. */
async function createPlaylist(user, name, description = 'Created with MusicCollab') {
  const body = { name, public: false, description };
  try {
    return await userRequest(user, { method: 'POST', url: '/me/playlists', data: body });
  } catch (err) {
    if (![403, 404, 405].includes(err.response?.status)) throw err;
    const spotifyUserId = user.connectedPlatforms.spotify.platformUserId;
    return userRequest(user, { method: 'POST', url: `/users/${spotifyUserId}/playlists`, data: body });
  }
}

/** Add track URIs to a playlist in chunks of 100. Returns { added, failed }. */
async function addItemsToPlaylist(user, playlistId, uris) {
  let added = 0, failed = 0;
  for (let i = 0; i < uris.length; i += 100) {
    const chunk = uris.slice(i, i + 100);
    try {
      await userRequest(user, { method: 'POST', url: `/playlists/${playlistId}/items`, data: { uris: chunk } });
      added += chunk.length;
    } catch (err) {
      console.warn('Spotify add items failed:', err.response?.status, err.response?.data?.error?.message);
      failed += chunk.length;
    }
  }
  return { added, failed };
}

module.exports = {
  request, userRequest, getAppToken, exchangeCode, getProfile,
  searchTracks, getGenreCounts, createPlaylist, addItemsToPlaylist,
};
