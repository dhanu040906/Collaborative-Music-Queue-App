/**
 * roomService.js — all room/queue business logic in one place.
 *
 * Both the REST controllers and the Socket.io handlers call these functions,
 * and every state change is broadcast from here, so the two entry points can
 * never drift apart.
 */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const Room = require('../models/Room');
const QueueItem = require('../models/QueueItem');
const presence = require('./presence');
const realtime = require('./realtime');
const spotify = require('./spotifyService');
const localTracks = require('./localTracks');
const { badRequest, forbidden, notFound, conflict } = require('../utils/httpError');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I confusion
const USER_FIELDS = 'displayName avatarUrl';

const sameId = (a, b) => a != null && b != null && String(a) === String(b);
const isId = (id) => mongoose.isValidObjectId(id);

function generateJoinCode(length = 6) {
  const bytes = crypto.randomBytes(length);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

// ─── Formatting ───────────────────────────────────────────────────────────────
function formatRoom(room, viewerId) {
  const owner = room.ownerId;
  const out = {
    id: room._id,
    name: room.name,
    joinCode: room.joinCode,
    vibe: room.vibe,
    ownerId: owner?._id || owner,
    ownerName: owner?.displayName,
    hasPassword: Boolean(room.passwordHash),
    nowPlayingId: room.nowPlayingId || null,
    isActive: room.isActive,
    createdAt: room.createdAt,
  };
  if (viewerId) {
    out.isOwner = sameId(out.ownerId, viewerId);
    out.isMember = out.isOwner || (room.memberIds || []).some((id) => sameId(id, viewerId));
    out.isBanned = (room.bannedIds || []).some((id) => sameId(id, viewerId));
  }
  return out;
}

/**
 * viewerId is optional. Broadcasts go to many users, so they include the raw
 * `votes` list and each client works out its own `myVote`.
 */
function formatItem(item, viewerId) {
  const votes = (item.votes || []).map((v) => ({ userId: String(v.userId), value: v.value }));
  return {
    id: item._id,
    roomId: item.roomId,
    spotifyTrackId: item.spotifyTrackId,
    title: item.title,
    artist: item.artist,
    albumArt: item.albumArt,
    durationMs: item.durationMs,
    source: item.source || (String(item.spotifyTrackId || '').startsWith('mock_') ? 'demo' : 'spotify'),
    audioUrl: item.audioUrl || '',
    voteCount: item.voteCount,
    votes,
    myVote: viewerId ? (votes.find((v) => sameId(v.userId, viewerId))?.value ?? 0) : undefined,
    status: item.status,
    completedAt: item.status === 'played' ? item.updatedAt : undefined,
    addedBy: {
      id: item.addedBy?._id || item.addedBy,
      displayName: item.addedBy?.displayName,
      avatarUrl: item.addedBy?.avatarUrl,
    },
    addedAt: item.createdAt,
  };
}

// ─── Loading & permission checks ──────────────────────────────────────────────
async function loadRoom(roomId, { withPassword = false } = {}) {
  if (!isId(roomId)) throw notFound('Room not found', 'ROOM_NOT_FOUND');
  const q = Room.findOne({ _id: roomId, isActive: true }).populate('ownerId', USER_FIELDS);
  if (withPassword) q.select('+passwordHash');
  const room = await q;
  if (!room) throw notFound('Room not found', 'ROOM_NOT_FOUND');
  return room;
}

const isOwner = (room, userId) => sameId(room.ownerId?._id || room.ownerId, userId);

function assertOwner(room, userId) {
  if (!isOwner(room, userId)) throw forbidden('Only the room owner can do this', 'NOT_OWNER');
}

function assertMember(room, userId) {
  if ((room.bannedIds || []).some((id) => sameId(id, userId))) throw forbidden('You were removed from this room', 'BANNED');
  if (isOwner(room, userId)) return;
  if (!(room.memberIds || []).some((id) => sameId(id, userId))) {
    throw forbidden('Join the room first', 'NOT_A_MEMBER');
  }
}

// ─── Queries ──────────────────────────────────────────────────────────────────
async function getQueue(roomId, viewerId) {
  const items = await QueueItem.find({ roomId, status: 'queued' })
    .populate('addedBy', USER_FIELDS)
    .sort({ voteCount: -1, createdAt: 1 });
  return items.map((i) => formatItem(i, viewerId));
}

async function getPlayedQueue(roomId, viewerId) {
  const items = await QueueItem.find({ roomId, status: 'played' })
    .populate('addedBy', USER_FIELDS)
    .sort({ updatedAt: -1 });
  return items.map((item) => formatItem(item, viewerId));
}

async function getNowPlaying(room, viewerId) {
  if (!room.nowPlayingId) return null;
  const item = await QueueItem.findById(room.nowPlayingId).populate('addedBy', USER_FIELDS);
  return item ? formatItem(item, viewerId) : null;
}

async function getRoomState(roomId, viewerId) {
  const room = await loadRoom(roomId);
  assertMember(room, viewerId);
  const [queue, playedQueue, nowPlaying, members] = await Promise.all([
    getQueue(roomId, viewerId), getPlayedQueue(roomId, viewerId), getNowPlaying(room, viewerId), presence.getMembers(String(roomId)),
  ]);
  return {
    room: formatRoom(room, viewerId), queue, playedQueue, nowPlaying, members,
    playback: {
      isPlaying: Boolean(room.playbackIsPlaying),
      positionMs: room.playbackPositionMs || 0,
      startedAt: room.playbackStartedAt || null,
    },
  };
}

async function broadcastQueue(roomId) {
  const [queue, playedQueue] = await Promise.all([getQueue(roomId), getPlayedQueue(roomId)]);
  realtime.toRoom(roomId, 'queue_reordered', queue);
  realtime.toRoom(roomId, 'played_queue_updated', playedQueue);
}

// ─── Rooms ────────────────────────────────────────────────────────────────────
async function createRoom(user, { name, vibe, password }) {
  const passwordHash = password ? await bcrypt.hash(password, 10) : null;
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const room = await Room.create({
        name: name.trim(), vibe: vibe || 'chill', joinCode: generateJoinCode(),
        ownerId: user._id, passwordHash, memberIds: [user._id],
      });
      await room.populate('ownerId', USER_FIELDS);
      return formatRoom(room, user._id);
    } catch (err) {
      if (err.code !== 11000) throw err; // join code collision → try another
    }
  }
  throw new Error('Could not generate a unique join code');
}

async function getRoomByCode(joinCode, viewerId) {
  const room = await Room.findOne({ joinCode: String(joinCode).toUpperCase(), isActive: true })
    .select('+passwordHash').populate('ownerId', USER_FIELDS);
  if (!room) throw notFound('Room not found', 'ROOM_NOT_FOUND');
  return formatRoom(room, viewerId);
}

async function getRoomById(roomId, viewerId) {
  const room = await loadRoom(roomId, { withPassword: true });
  return formatRoom(room, viewerId);
}

async function joinRoom(roomId, user, password) {
  const room = await loadRoom(roomId, { withPassword: true });
  if ((room.bannedIds || []).some((id) => sameId(id, user._id))) {
    throw forbidden('You were removed from this room', 'BANNED');
  }
  const alreadyMember = isOwner(room, user._id) || room.memberIds.some((id) => sameId(id, user._id));
  if (room.passwordHash && !alreadyMember) {
    if (!password) throw badRequest('This room needs a password', 'PASSWORD_REQUIRED');
    if (!(await bcrypt.compare(password, room.passwordHash))) throw forbidden('Wrong room password', 'WRONG_PASSWORD');
  }
  if (!alreadyMember) await Room.updateOne({ _id: room._id }, { $addToSet: { memberIds: user._id } });
  room.memberIds.push(user._id);
  return formatRoom(room, user._id);
}

async function deleteRoom(roomId, user) {
  const room = await loadRoom(roomId);
  assertOwner(room, user._id);
  await Room.updateOne({ _id: room._id }, {
    isActive: false,
    nowPlayingId: null,
    playbackIsPlaying: false,
    playbackPositionMs: 0,
    playbackStartedAt: null,
  });
  await QueueItem.deleteMany({ roomId: room._id, status: 'queued' });
  realtime.toRoom(room._id, 'room_closed', { roomId: room._id });
  realtime.closeRoom(room._id);
  await presence.clearRoom(String(room._id));
}

async function getUserRooms(userId) {
  const rooms = await Room.find({ $or: [{ ownerId: userId }, { memberIds: userId }] })
    .select('+passwordHash')
    .populate('ownerId', USER_FIELDS)
    .sort({ updatedAt: -1 })
    .limit(50);
  return rooms.map((r) => formatRoom(r, userId));
}

// ─── Queue ────────────────────────────────────────────────────────────────────
async function addSong(roomId, user, song) {
  const room = await loadRoom(roomId);
  assertMember(room, user._id);
  const requestedId = String(song.spotifyTrackId || '');
  const source = song.source || (requestedId.startsWith('mock_') ? 'demo' : 'spotify');
  let track = { ...song, source };
  if (source === 'local') {
    track = await localTracks.findById(requestedId);
    if (!track) throw badRequest('That local audio file is no longer available', 'LOCAL_TRACK_NOT_FOUND');
  }
  let item;
  try {
    item = await QueueItem.create({
      roomId: room._id, addedBy: user._id,
      source: track.source,
      spotifyTrackId: track.spotifyTrackId,
      audioUrl: track.audioUrl || '',
      title: track.title, artist: track.artist,
      albumArt: track.albumArt || '', durationMs: track.durationMs || 0,
    });
  } catch (err) {
    if (err.code === 11000) throw conflict('That song is already in this room', 'DUPLICATE_SONG');
    throw err;
  }
  await item.populate('addedBy', USER_FIELDS);
  realtime.toRoom(room._id, 'song_added', formatItem(item));
  await broadcastQueue(room._id);
  return formatItem(item, user._id);
}

/**
 * Atomic vote: same value again removes the vote, the opposite value flips it.
 * Each branch is a single conditional update, so concurrent votes can't
 * overwrite each other; if the condition no longer matches we re-read and retry.
 */
async function vote(roomId, itemId, user, value) {
  if (![1, -1].includes(value)) throw badRequest('value must be 1 or -1', 'BAD_VOTE');
  if (!isId(itemId)) throw notFound('Song not found', 'SONG_NOT_FOUND');
  const room = await loadRoom(roomId);
  assertMember(room, user._id);
  const uid = user._id;

  for (let attempt = 0; attempt < 5; attempt++) {
    const item = await QueueItem.findOne({ _id: itemId, roomId: room._id, status: 'queued' }).select('votes');
    if (!item) throw notFound('Song not found', 'SONG_NOT_FOUND');
    const existing = item.votes.find((v) => sameId(v.userId, uid));

    let res;
    if (!existing) {
      res = await QueueItem.updateOne(
        { _id: itemId, 'votes.userId': { $ne: uid } },
        { $push: { votes: { userId: uid, value } }, $inc: { voteCount: value } },
      );
    } else if (existing.value === value) {
      res = await QueueItem.updateOne(
        { _id: itemId, votes: { $elemMatch: { userId: uid, value } } },
        { $pull: { votes: { userId: uid } }, $inc: { voteCount: -value } },
      );
    } else {
      res = await QueueItem.updateOne(
        { _id: itemId, votes: { $elemMatch: { userId: uid, value: existing.value } } },
        { $set: { 'votes.$.value': value }, $inc: { voteCount: 2 * value } },
      );
    }
    if (res.modifiedCount === 1) break;
  }

  const updated = await QueueItem.findById(itemId).populate('addedBy', USER_FIELDS);
  realtime.toRoom(room._id, 'vote_updated', { queueItemId: updated._id, newVoteCount: updated.voteCount });
  await broadcastQueue(room._id);
  return formatItem(updated, uid);
}

async function removeSong(roomId, itemId, user) {
  if (!isId(itemId)) throw notFound('Song not found', 'SONG_NOT_FOUND');
  const room = await loadRoom(roomId);
  const item = await QueueItem.findOne({ _id: itemId, roomId: room._id });
  if (!item) throw notFound('Song not found', 'SONG_NOT_FOUND');
  if (!isOwner(room, user._id) && !sameId(item.addedBy, user._id)) {
    throw forbidden('Only the owner or the person who added it can remove this song', 'NOT_ALLOWED');
  }
  await item.deleteOne();
  realtime.toRoom(room._id, 'song_removed', { itemId });
  if (sameId(room.nowPlayingId, itemId)) {
    await Room.updateOne({ _id: room._id }, {
      nowPlayingId: null, playbackIsPlaying: false, playbackPositionMs: 0, playbackStartedAt: null,
    });
    realtime.toRoom(room._id, 'now_playing', null);
    realtime.toRoom(room._id, 'playback_state', { isPlaying: false, positionMs: 0, startedAt: null });
  }
  await broadcastQueue(room._id);
}

async function clearQueue(roomId, user) {
  const room = await loadRoom(roomId);
  assertOwner(room, user._id);
  await QueueItem.deleteMany({ roomId: room._id, status: 'queued' });
  realtime.toRoom(room._id, 'queue_cleared', {});
  await broadcastQueue(room._id);
}

/**
 * Advance "now playing" to the top-voted queued song. Local tracks begin
 * playback in each room member's browser after that member enables sound.
 * @param {boolean} skipped mark the current song as skipped rather than played
 */
async function playNext(roomId, user, { skipped = false } = {}) {
  const room = await loadRoom(roomId);
  if (skipped) assertOwner(room, user._id);
  else assertMember(room, user._id);
  if (room.nowPlayingId) {
    await QueueItem.updateOne({ _id: room.nowPlayingId }, { status: skipped ? 'skipped' : 'played' });
  }
  const next = await QueueItem.findOneAndUpdate(
    { roomId: room._id, status: 'queued' },
    { status: 'playing' },
    { sort: { voteCount: -1, createdAt: 1 }, returnDocument: 'after' },
  ).populate('addedBy', USER_FIELDS);
  const isPlaying = next?.source === 'local' && Boolean(next.audioUrl);
  const startedAt = isPlaying ? new Date() : null;
  await Room.updateOne({ _id: room._id }, {
    nowPlayingId: next?._id || null,
    playbackIsPlaying: isPlaying,
    playbackPositionMs: 0,
    playbackStartedAt: startedAt,
  });
  const nowPlaying = next ? formatItem(next) : null;
  realtime.toRoom(room._id, 'now_playing', nowPlaying);
  realtime.toRoom(room._id, 'playback_state', { isPlaying, positionMs: 0, startedAt });
  await broadcastQueue(room._id);
  return nowPlaying;
}

async function controlPlayback(roomId, user, { action, positionMs }) {
  const room = await loadRoom(roomId);
  assertOwner(room, user._id);
  if (!room.nowPlayingId) throw badRequest('Start a local song before using playback controls', 'NO_SONG_PLAYING');

  const current = await QueueItem.findById(room.nowPlayingId).select('source audioUrl durationMs');
  if (!current || current.source !== 'local' || !current.audioUrl) {
    throw badRequest('Playback controls are available for local audio tracks', 'NOT_LOCAL_AUDIO');
  }

  const now = new Date();
  const previousPosition = room.playbackPositionMs || 0;
  const runningPosition = room.playbackIsPlaying && room.playbackStartedAt
    ? previousPosition + Math.max(0, now.getTime() - new Date(room.playbackStartedAt).getTime())
    : previousPosition;
  let nextPosition = Number.isFinite(positionMs) ? Math.max(0, Math.floor(positionMs)) : runningPosition;
  if (current.durationMs > 0) nextPosition = Math.min(nextPosition, current.durationMs);

  let isPlaying = Boolean(room.playbackIsPlaying);
  let startedAt = room.playbackStartedAt || null;
  if (action === 'play') {
    isPlaying = true;
    startedAt = now;
  } else if (action === 'pause') {
    isPlaying = false;
    startedAt = null;
  } else if (action === 'seek') {
    startedAt = isPlaying ? now : null;
  }

  await Room.updateOne({ _id: room._id }, {
    playbackIsPlaying: isPlaying,
    playbackPositionMs: nextPosition,
    playbackStartedAt: startedAt,
  });
  const playback = { isPlaying, positionMs: nextPosition, startedAt };
  realtime.toRoom(room._id, 'playback_state', playback);
  return playback;
}

async function kickMember(roomId, user, targetUserId) {
  if (!isId(targetUserId)) throw notFound('User not found', 'USER_NOT_FOUND');
  const room = await loadRoom(roomId);
  assertOwner(room, user._id);
  if (sameId(targetUserId, user._id)) throw badRequest("You can't kick yourself", 'BAD_REQUEST');
  await Room.updateOne({ _id: room._id }, { $addToSet: { bannedIds: targetUserId }, $pull: { memberIds: targetUserId } });
  await presence.removeUser(String(room._id), String(targetUserId));
  realtime.toUser(targetUserId, 'kicked', { roomId: room._id, reason: 'Removed by the room owner' });
  realtime.removeUserFromRoom(targetUserId, room._id);
  realtime.toRoom(room._id, 'member_left', { userId: String(targetUserId) });
  realtime.toRoom(room._id, 'members_updated', await presence.getMembers(String(room._id)));
}

// ─── Analytics & export ───────────────────────────────────────────────────────
async function getAnalytics(roomId, viewerId) {
  const room = await loadRoom(roomId);
  assertMember(room, viewerId);
  const items = await QueueItem.find({ roomId: room._id }).populate('addedBy', USER_FIELDS).populate('votes.userId', USER_FIELDS);

  const top = [...items].sort((a, b) => b.voteCount - a.voteCount)[0];
  const activity = new Map(); // userId -> { user, songsAdded, votesCast }
  const bump = (u, field) => {
    if (!u?._id) return;
    const key = String(u._id);
    if (!activity.has(key)) activity.set(key, { userId: key, displayName: u.displayName, avatarUrl: u.avatarUrl, songsAdded: 0, votesCast: 0 });
    activity.get(key)[field] += 1;
  };
  for (const item of items) {
    bump(item.addedBy, 'songsAdded');
    item.votes.forEach((v) => bump(v.userId, 'votesCast'));
  }
  const contributors = [...activity.values()]
    .map((c) => ({ ...c, score: c.songsAdded * 2 + c.votesCast }))
    .sort((a, b) => b.score - a.score);

  const spotifyIds = items
    .filter((item) => item.source !== 'local' && !String(item.spotifyTrackId).startsWith('mock_'))
    .map((item) => item.spotifyTrackId);
  const genres = await spotify.getGenreCounts(spotifyIds);

  return {
    totalSongs: items.length,
    totalVotes: items.reduce((n, i) => n + i.votes.length, 0),
    played: items.filter((i) => i.status === 'played').length,
    mostVotedSong: top ? formatItem(top) : null,
    mostActiveContributor: contributors[0] || null,
    contributors: contributors.slice(0, 10),
    genres: Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([genre, count]) => ({ genre, count })),
  };
}

async function exportToSpotify(roomId, user, name) {
  if (user.isGuest) throw forbidden('Guest accounts cannot export playlists', 'GUEST_ACCOUNT_RESTRICTED');
  const room = await loadRoom(roomId);
  assertMember(room, user._id);
  const items = await QueueItem.find({ roomId: room._id, status: { $in: ['playing', 'played', 'queued'] } })
    .sort({ status: 1, voteCount: -1, createdAt: 1 });
  const real = items.filter((i) => i.source !== 'local' && !i.spotifyTrackId.startsWith('mock_'));
  if (!real.length) throw badRequest('No Spotify songs to export (demo songs from the mock library can\'t be exported)', 'NOTHING_TO_EXPORT');

  const playlist = await spotify.createPlaylist(user, name || `${room.name} · MusicCollab`, `Exported from MusicCollab room ${room.joinCode}`);
  const result = await spotify.addItemsToPlaylist(user, playlist.id, real.map((i) => `spotify:track:${i.spotifyTrackId}`));
  return {
    playlistUrl: playlist.external_urls?.spotify,
    added: result.added,
    failed: result.failed,
    skipped: items.length - real.length,
  };
}

module.exports = {
  formatItem, formatRoom, loadRoom, assertMember, isOwner,
  getQueue, getPlayedQueue, getRoomState, createRoom, getRoomByCode, getRoomById, joinRoom, deleteRoom, getUserRooms,
  addSong, vote, removeSong, clearQueue, playNext, controlPlayback, kickMember, getAnalytics, exportToSpotify,
};
