// Central place for environment configuration.
// Values marked "FILL IN" in .env.example must be provided by you.
require('dotenv').config();

const env = process.env;

const config = {
  isProd: env.NODE_ENV === 'production',
  port: Number(env.PORT) || 3000,
  // Comma-separated list allowed (e.g. production + preview URLs). The first one
  // is where OAuth logins send people back to.
  frontendUrls: (env.FRONTEND_URL || 'http://localhost:5173').split(',').map((u) => u.trim().replace(/\/$/, '')).filter(Boolean),
  mongoUri: env.MONGODB_URI,
  redisUrl: env.REDIS_URL || '',            // empty → in-memory fallback (single server only)
  jwtSecret: env.JWT_SECRET,
  jwtExpiresIn: env.JWT_EXPIRES_IN || '7d',
  spotify: {
    clientId: env.SPOTIFY_CLIENT_ID,
    clientSecret: env.SPOTIFY_CLIENT_SECRET,
    redirectUri: env.SPOTIFY_REDIRECT_URI || 'http://localhost:3000/auth/spotify/callback',
  },
  google: {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/youtube/callback',
  },
};

config.frontendUrl = config.frontendUrls[0];

// Hard requirements: the server refuses to start without these.
const missing = [];
if (!config.mongoUri) missing.push('MONGODB_URI');
if (!config.jwtSecret || config.jwtSecret.startsWith('FILL_IN')) missing.push('JWT_SECRET');
if (missing.length) {
  console.error(`❌ Missing required env vars: ${missing.join(', ')}. Copy .env.example to .env and fill them in.`);
  process.exit(1);
}

// Production safety checks: catch config that works locally but is unsafe or broken live.
if (config.isProd) {
  if (config.jwtSecret.length < 32) {
    console.error('❌ JWT_SECRET must be at least 32 characters in production (try: openssl rand -hex 32).');
    process.exit(1);
  }
  if (config.frontendUrls.some((u) => u.includes('localhost'))) {
    console.warn('⚠️  FRONTEND_URL points at localhost in production: browsers on your live site will be blocked by CORS.');
  }
  if (config.spotify.redirectUri.includes('localhost')) {
    console.warn('⚠️  SPOTIFY_REDIRECT_URI points at localhost in production: Spotify login will fail.');
  }
}

const filled = (v) => Boolean(v) && !String(v).startsWith('FILL_IN');

// Soft requirements: the feature is disabled (with a clear error) until filled in.
config.spotify.enabled = filled(config.spotify.clientId) && filled(config.spotify.clientSecret);
config.google.enabled = filled(config.google.clientId) && filled(config.google.clientSecret);

if (!config.spotify.enabled) {
  console.warn('⚠️  Spotify credentials not set: search uses the built-in mock library; Spotify login/export are disabled.');
}
if (!config.google.enabled) {
  console.warn('⚠️  Google credentials not set: YouTube connect/transfer is disabled.');
}

module.exports = config;
