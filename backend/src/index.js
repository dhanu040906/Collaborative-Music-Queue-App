const config = require('./config'); // loads .env and validates required vars
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const mongoose = require('mongoose');
const { connectDB } = require('./db');
const cache = require('./services/cache');
const presence = require('./services/presence');
const { failInterruptedTransfers } = require('./services/transferService');
const authRouter     = require('./routes/auth');
const roomsRouter    = require('./routes/rooms');
const queueRouter    = require('./routes/queue');
const spotifyRouter  = require('./routes/spotify');
const transferRouter = require('./routes/transfer');
const usersRouter    = require('./routes/users');
const localTracksRouter = require('./routes/localTracks');
const errorHandler   = require('./middleware/errorHandler');
const { initSocket } = require('./sockets/roomSocket');

const app    = express();
const server = http.createServer(app);
const ALLOWED_ORIGINS = config.frontendUrls;

const io = new Server(server, {
  cors: { origin: ALLOWED_ORIGINS, credentials: true },
});

// --- Global Middleware ---
app.set('trust proxy', 1); // correct client IPs for rate limiting behind Railway/Render proxies
app.use(helmet());
app.use(cors({ origin: ALLOWED_ORIGINS, credentials: true }));
app.use(express.json({ limit: '100kb' }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));

// --- Health ---
app.get('/ping', (_req, res) => res.json({ message: 'pong', ts: Date.now() }));

// --- REST Routes ---
app.use('/auth',          authRouter);
app.use('/api/rooms',     roomsRouter);
app.use('/api/rooms',     queueRouter);
app.use('/api/spotify',   spotifyRouter);
app.use('/api/transfer',  transferRouter);
app.use('/api/users',     usersRouter);
app.use('/api/local-tracks', localTracksRouter);

// --- 404 + Global Error Handler ---
app.use((req, res) => res.status(404).json({ error: `No route ${req.method} ${req.path}`, code: 'NOT_FOUND' }));
app.use(errorHandler);

// --- WebSocket ---
initSocket(io);

// --- Start ---
async function start() {
  await connectDB();
  await cache.ready();
  await presence.resetAll();
  await failInterruptedTransfers();
  server.listen(config.port, () => {
    console.log(`🚀 Server on http://localhost:${config.port} (allowing ${ALLOWED_ORIGINS.join(', ')})`);
  });
}

// Hosts (Render, Railway, Docker) send SIGTERM before stopping the process:
// stop accepting connections, then close the database cleanly.
let shuttingDown = false;
function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} received, shutting down…`);
  io.close();
  server.close(async () => {
    await mongoose.disconnect().catch(() => {});
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref(); // don't hang forever
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start().catch((err) => {
  // Explain the common case (database not reachable) instead of dumping a stack trace
  if (err.name === 'MongooseServerSelectionError' || /ECONNREFUSED|ENOTFOUND|querySrv/.test(err.message)) {
    const target = config.mongoUri.split('@').pop();
    console.error(`\n❌ Can't reach MongoDB at ${target}`);
    if (/localhost|127\.0\.0\.1/.test(target)) {
      console.error('   Local MongoDB isn\'t running. Start it with:  sudo systemctl enable --now mongod');
    } else {
      console.error('   Check MONGODB_URI in .env, your Atlas user/password, and Atlas → Network Access (allow your IP).');
    }
    console.error('   Then save any file (or type rs) to restart.\n');
  } else {
    console.error('Startup failed:', err);
  }
  process.exit(1);
});

module.exports = { app, server };
