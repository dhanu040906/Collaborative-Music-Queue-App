const bcrypt = require('bcryptjs');
const config = require('../config');
const User = require('../models/User');
const spotify = require('../services/spotifyService');
const { makeOAuth2Client } = require('../services/platforms/YouTubePlatform');
const { signUserToken, verifyUserToken, signState, verifyState } = require('../utils/jwt');
const { conflict, unauthorized, forbidden } = require('../utils/httpError');

const FRONTEND_URL = config.frontendUrl;

function formatUser(user) {
  return {
    id:                 user._id,
    displayName:        user.displayName,
    avatarUrl:          user.avatarUrl,
    isGuest:            user.isGuest,
    email:              user.email || '',
    connectedPlatforms: user.platformStatus ? user.platformStatus() : {},
  };
}

const avatarFor = (seed) =>
  `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(seed)}`;

// Send the JWT back in the URL *fragment* (#token=…): fragments are never sent
// to servers, so the token doesn't end up in access logs or Referer headers.
const safeReturnTo = (value) => {
  const path = String(value || '');
  return path.startsWith('/') && !path.startsWith('//') ? path : '';
};

const redirectWithToken = (res, userId, platform, returnTo) => {
  const params = new URLSearchParams({ token: signUserToken(userId), platform });
  if (returnTo) params.set('returnTo', returnTo);
  res.redirect(`${FRONTEND_URL}/callback#${params.toString()}`);
};

const redirectWithOAuthError = (res, path, error) => {
  const target = new URL(safeReturnTo(path) || '/profile', FRONTEND_URL);
  target.searchParams.set('error', error);
  res.redirect(target.toString());
};

function returnToFromState(state) {
  try { return safeReturnTo(verifyState(String(state || '')).returnTo); }
  catch { return ''; }
}

/**
 * OAuth "state": a short-lived signed value carrying the logged-in user's id
 * (if any). It replaces passing the raw session JWT through Spotify/Google.
 */
function stateFromQuery(req) {
  let userId;
  try { userId = verifyUserToken(String(req.query.token || '')).userId; } catch { /* rejected below */ }
  return signState({ userId, mode: 'link', returnTo: safeReturnTo(req.query.returnTo) });
}

async function requireLinkableUser(req, res) {
  let userId;
  try { userId = verifyUserToken(String(req.query.token || '')).userId; } catch { /* not signed in */ }
  if (!userId) {
    redirectWithOAuthError(res, req.query.returnTo, 'login_required');
    return null;
  }
  const user = await User.findById(userId);
  if (!user) {
    redirectWithOAuthError(res, req.query.returnTo, 'login_required');
    return null;
  }
  if (user.isGuest) {
    redirectWithOAuthError(res, req.query.returnTo, 'guest_account');
    return null;
  }
  return user;
}

// ─── Guest & email/password ───────────────────────────────────────────────────

// POST /auth/guest  { displayName? }
exports.guestLogin = async (req, res) => {
  const raw = (req.body.displayName || '').trim();
  const displayName = raw || `Guest${Math.floor(Math.random() * 9000) + 1000}`;
  const user = await User.create({ displayName, avatarUrl: avatarFor(displayName + Date.now()), isGuest: true });
  res.status(201).json({ token: signUserToken(user._id), user: formatUser(user) });
};

// POST /auth/register  { email, password, displayName }
exports.register = async (req, res) => {
  const { email, password, displayName } = req.body;
  if (await User.exists({ email })) throw conflict('An account with this email already exists', 'EMAIL_TAKEN');
  const user = await User.create({
    email, displayName, isGuest: false,
    passwordHash: await bcrypt.hash(password, 10),
    avatarUrl: avatarFor(email),
  });
  res.status(201).json({ token: signUserToken(user._id), user: formatUser(user) });
};

// POST /auth/login  { email, password }
exports.login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  // Same message for unknown email and wrong password, so emails can't be probed
  if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
    throw unauthorized('Wrong email or password', 'BAD_CREDENTIALS');
  }
  res.json({ token: signUserToken(user._id), user: formatUser(user) });
};

// GET /auth/me  (protected)
exports.getMe = (req, res) => res.json(formatUser(req.user));

// ─── Spotify OAuth ────────────────────────────────────────────────────────────

// GET /auth/spotify?token=<JWT> — link Spotify to a registered MusicCollab account
exports.spotifyConnect = async (req, res) => {
  if (!config.spotify.enabled) return redirectWithOAuthError(res, req.query.returnTo, 'spotify_not_configured');
  if (!await requireLinkableUser(req, res)) return;
  const params = new URLSearchParams({
    response_type: 'code',
    client_id:     config.spotify.clientId,
    redirect_uri:  config.spotify.redirectUri,
    scope: [
      'user-read-private',
      'user-read-email',
      'playlist-read-private',
      'playlist-modify-private',
      'playlist-modify-public',
    ].join(' '),
    // Always show Spotify's authorization screen; if another account is already
    // signed in, the user can switch accounts at Spotify before approving.
    show_dialog: 'true',
    state: stateFromQuery(req),
  });
  res.redirect(`https://accounts.spotify.com/authorize?${params}`);
};

// GET /auth/spotify/callback
exports.spotifyCallback = async (req, res) => {
  const { code, state, error } = req.query;
  if (error || !code) return redirectWithOAuthError(res, returnToFromState(state), 'spotify_denied');
  let stateUserId;
  let oauthState;
  try { oauthState = verifyState(String(state || '')); stateUserId = oauthState.userId; }
  catch { return res.redirect(`${FRONTEND_URL}/profile?error=invalid_state`); }

  if (oauthState.mode !== 'link' || !stateUserId) return redirectWithOAuthError(res, oauthState.returnTo, 'login_required');
  const user = await User.findById(stateUserId);
  if (!user) return redirectWithOAuthError(res, oauthState.returnTo, 'login_required');
  if (user.isGuest) return redirectWithOAuthError(res, oauthState.returnTo, 'guest_account');

  const td = await spotify.exchangeCode(code);
  const profile = await spotify.getProfile(td.access_token);

  const platformData = {
    platformUserId: profile.id,
    accessToken:    td.access_token,
    refreshToken:   td.refresh_token,
    expiresAt:      new Date(Date.now() + td.expires_in * 1000),
  };
  const avatarUrl = profile.images?.[0]?.url;
  user.set('connectedPlatforms.spotify', platformData);
  if (avatarUrl) user.avatarUrl = avatarUrl;
  await user.save();
  redirectWithToken(res, user._id, 'spotify', oauthState.returnTo);
};

// ─── YouTube OAuth ────────────────────────────────────────────────────────────

// GET /auth/youtube?token=<JWT> — link YouTube to a registered MusicCollab account
exports.youtubeConnect = async (req, res) => {
  if (!config.google.enabled) return redirectWithOAuthError(res, req.query.returnTo, 'youtube_not_configured');
  if (!await requireLinkableUser(req, res)) return;
  const url = makeOAuth2Client().generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/youtube',
      'https://www.googleapis.com/auth/userinfo.profile',
      'https://www.googleapis.com/auth/userinfo.email',
    ],
    prompt: 'select_account consent',
    state:  stateFromQuery(req),
  });
  res.redirect(url);
};

// GET /auth/youtube/callback
exports.youtubeCallback = async (req, res) => {
  const { code, state, error } = req.query;
  if (error || !code) return redirectWithOAuthError(res, returnToFromState(state), 'youtube_denied');
  let stateUserId;
  let oauthState;
  try { oauthState = verifyState(String(state || '')); stateUserId = oauthState.userId; }
  catch { return res.redirect(`${FRONTEND_URL}/profile?error=invalid_state`); }

  if (oauthState.mode !== 'link' || !stateUserId) return redirectWithOAuthError(res, oauthState.returnTo, 'login_required');
  const user = await User.findById(stateUserId);
  if (!user) return redirectWithOAuthError(res, oauthState.returnTo, 'login_required');
  if (user.isGuest) return redirectWithOAuthError(res, oauthState.returnTo, 'guest_account');

  const oauth2Client = makeOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  const { google } = require('googleapis');
  const { data: profile } = await google.oauth2({ version: 'v2', auth: oauth2Client }).userinfo.get();

  const platformData = {
    platformUserId: profile.id,
    accessToken:    tokens.access_token,
    refreshToken:   tokens.refresh_token,
    expiresAt:      tokens.expiry_date ? new Date(tokens.expiry_date) : undefined,
  };

  user.set('connectedPlatforms.youtube', platformData);
  if (profile.picture) user.avatarUrl = profile.picture;
  await user.save();
  redirectWithToken(res, user._id, 'youtube', oauthState.returnTo);
};

// ─── Disconnect ───────────────────────────────────────────────────────────────

// DELETE /auth/disconnect/:platform
exports.disconnectPlatform = async (req, res) => {
  if (req.user.isGuest) throw forbidden('Guest accounts cannot manage music service links', 'GUEST_ACCOUNT_RESTRICTED');
  const { platform } = req.params;
  if (!['spotify', 'youtube'].includes(platform)) {
    return res.status(400).json({ error: 'Unknown platform', code: 'BAD_REQUEST' });
  }
  await User.findByIdAndUpdate(req.user._id, { $unset: { [`connectedPlatforms.${platform}`]: 1 } });
  res.json({ message: `${platform} disconnected` });
};
