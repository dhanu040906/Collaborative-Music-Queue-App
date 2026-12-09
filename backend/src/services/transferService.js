/**
 * transferService.js
 *
 * Orchestrates cross-platform playlist transfers.
 * Works entirely through the platform adapter interface so adding
 * a new platform (Deezer, Apple Music, etc.) only requires a new adapter.
 *
 * Transfers run as background jobs (a Transfer document in MongoDB):
 *   1. Fetch all tracks from source playlist
 *   2. Search for each track on the destination platform (progress saved as it goes)
 *   3. Create a new playlist on the destination
 *   4. Add all matched tracks to the new playlist
 *   5. Save the result: matched, failed, playlist URL
 *
 * The client gets a job id immediately, then follows progress via
 * GET /api/transfer/:id or the `transfer_progress` socket event.
 */

const SpotifyPlatform = require('./platforms/SpotifyPlatform');
const YouTubePlatform = require('./platforms/YouTubePlatform');
const Transfer = require('../models/Transfer');
const User = require('../models/User');
const realtime = require('./realtime');
const { HttpError, conflict } = require('../utils/httpError');

const PLATFORMS = {
  spotify: SpotifyPlatform,
  youtube: YouTubePlatform,
};

const CONCURRENCY = 5;           // parallel searches per batch (don't hammer the APIs)
const PROGRESS_EVERY_MS = 1000;  // throttle DB writes / socket pushes

/**
 * Get a platform adapter by name.
 * @param {'spotify'|'youtube'} name
 */
function getPlatform(name) {
  const platform = PLATFORMS[name];
  if (!platform) throw new HttpError(400, `Unknown platform: ${name}`, 'BAD_PLATFORM');
  return platform;
}

function formatTransfer(t) {
  return {
    id:               t._id,
    status:           t.status,
    phase:            t.phase,
    sourcePlatform:   t.sourcePlatform,
    destPlatform:     t.destPlatform,
    destPlaylistName: t.destPlaylistName,
    totalTracks:      t.totalTracks,
    processed:        t.processed,
    transferred:      t.transferred,
    failed:           t.failed,
    failedTracks:     t.failedTracks,
    playlistUrl:      t.playlistUrl,
    error:            t.error,
    errorCode:        t.errorCode,
    createdAt:        t.createdAt,
    finishedAt:       t.finishedAt,
  };
}

/**
 * Create a transfer job and start it in the background.
 * @returns the job, formatted (status "pending")
 */
async function startTransfer(user, { sourcePlatform, sourcePlaylistId, destPlatform, destPlaylistName }) {
  if (sourcePlatform === destPlatform) {
    throw new HttpError(400, 'Source and destination platforms must differ', 'SAME_PLATFORM');
  }
  getPlatform(sourcePlatform); getPlatform(destPlatform);

  // One running transfer per user keeps API quotas predictable
  const active = await Transfer.exists({ userId: user._id, status: { $in: ['pending', 'running'] } });
  if (active) throw conflict('You already have a transfer in progress', 'TRANSFER_IN_PROGRESS');

  const job = await Transfer.create({ userId: user._id, sourcePlatform, sourcePlaylistId, destPlatform, destPlaylistName });
  setImmediate(() => runTransfer(job._id).catch((err) => console.error('Transfer runner crashed:', err)));
  return formatTransfer(job);
}

/** Runs a job to completion, saving progress and the outcome on the Transfer document. */
async function runTransfer(jobId) {
  const job = await Transfer.findById(jobId);
  if (!job || job.status !== 'pending') return;
  const user = await User.findById(job.userId);

  let lastPush = 0;
  const save = async (force = false) => {
    if (!force && Date.now() - lastPush < PROGRESS_EVERY_MS) return;
    lastPush = Date.now();
    await job.save();
    realtime.toUser(job.userId, 'transfer_progress', formatTransfer(job));
  };

  try {
    if (!user) throw new HttpError(404, 'User no longer exists', 'USER_NOT_FOUND');
    const source = getPlatform(job.sourcePlatform);
    const dest   = getPlatform(job.destPlatform);
    job.status = 'running';

    // 1. Read the source playlist
    job.phase = 'reading';
    await save(true);
    const tracks = await source.getPlaylistTracks(user, job.sourcePlaylistId);
    if (!tracks.length) {
      throw new HttpError(422, 'Source playlist is empty or could not be read', 'EMPTY_PLAYLIST');
    }
    job.totalTracks = tracks.length;

    // 2. Find each track on the destination
    job.phase = 'matching';
    await save(true);
    const matched = [];
    for (let i = 0; i < tracks.length; i += CONCURRENCY) {
      const batch = tracks.slice(i, i + CONCURRENCY);
      const hits = await Promise.all(batch.map((t) => dest.searchTrack(user, t.title, t.artist)));
      hits.forEach((hit, k) => {
        if (hit) matched.push(hit);
        else job.failedTracks.push({ title: batch[k].title, artist: batch[k].artist, reason: 'Not found on destination' });
      });
      job.processed = Math.min(tracks.length, i + batch.length);
      await save();
    }

    if (!matched.length) {
      job.failed = tracks.length;
      job.phase = 'finished';
      job.status = 'done';
      job.finishedAt = new Date();
      await save(true);
      return;
    }

    // 3. Create the destination playlist
    job.phase = 'creating';
    await save(true);
    const newPlaylist = await dest.createPlaylist(user, job.destPlaylistName);
    job.playlistUrl = newPlaylist.url || null;

    // 4. Add the matched tracks (adapters batch internally)
    job.phase = 'adding';
    await save(true);
    const addResult = await dest.addTracksToPlaylist(user, newPlaylist.platformPlaylistId, matched.map((t) => t.platformTrackId));

    job.transferred = addResult.added;
    job.failed = job.failedTracks.length + addResult.failed;
    job.phase = 'finished';
    job.status = 'done';
  } catch (err) {
    // Keep whatever progress we made so the user can see how far it got
    job.status = 'failed';
    job.error = err.status ? err.message : 'Transfer failed unexpectedly';
    job.errorCode = err.code && typeof err.code === 'string' ? err.code : 'TRANSFER_FAILED';
    if (!err.status) console.error(`Transfer ${jobId} failed:`, err.response?.status || '', err.message);
  }
  job.finishedAt = new Date();
  await save(true);
}

async function getTransfer(user, id) {
  const job = await Transfer.findOne({ _id: id, userId: user._id });
  if (!job) throw new HttpError(404, 'Transfer not found', 'TRANSFER_NOT_FOUND');
  return formatTransfer(job);
}

async function listTransfers(user) {
  const jobs = await Transfer.find({ userId: user._id }).sort({ createdAt: -1 }).limit(10);
  return jobs.map(formatTransfer);
}

/**
 * Called at startup: jobs that were running when the server stopped can't
 * resume (their in-memory state is gone), so mark them failed.
 */
async function failInterruptedTransfers() {
  const res = await Transfer.updateMany(
    { status: { $in: ['pending', 'running'] } },
    { status: 'failed', error: 'The server restarted during this transfer. Please start it again.', errorCode: 'INTERRUPTED', finishedAt: new Date() },
  );
  if (res.modifiedCount) console.warn(`⚠️  Marked ${res.modifiedCount} interrupted transfer(s) as failed`);
}

/**
 * Fetch playlists from a connected platform for a user.
 */
async function getUserPlaylists(user, platformName) {
  return getPlatform(platformName).getUserPlaylists(user);
}

/**
 * Preview tracks in a playlist (before transfer).
 */
async function getPlaylistTracks(user, platformName, playlistId) {
  return getPlatform(platformName).getPlaylistTracks(user, playlistId);
}

module.exports = {
  startTransfer,
  runTransfer,
  getTransfer,
  listTransfers,
  failInterruptedTransfers,
  getUserPlaylists,
  getPlaylistTracks,
  PLATFORMS, // exported so tests can register a fake platform
  SUPPORTED_PLATFORMS: Object.keys(PLATFORMS),
};
