/**
 * roomSocket.js — real-time layer.
 *
 * Presence (join/leave) lives here. Queue actions sent over the socket call
 * the same roomService functions as the REST API, which do the broadcasting.
 *
 * Client → Server: join_room, leave_room, add_song, vote, remove_song,
 *                  skip_song, play_next, clear_queue, kick_member
 * Server → Client: room_state, members_updated, member_joined, member_left,
 *                  song_added, song_removed, vote_updated, queue_reordered,
 *                  queue_cleared, now_playing, kicked, room_closed, error
 */
const User = require('../models/User');
const rooms = require('../services/roomService');
const presence = require('../services/presence');
const realtime = require('../services/realtime');
const { verifyUserToken } = require('../utils/jwt');

function initSocket(io) {
  realtime.setIo(io);

  // Verify the JWT on the handshake and load the user once per connection
  io.use(async (socket, next) => {
    try {
      const { userId } = verifyUserToken(socket.handshake.auth?.token);
      const user = await User.findById(userId);
      if (!user) return next(new Error('Unauthorized'));
      socket.data.user = user;
      socket.data.rooms = new Set();
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    const userId = String(user._id);
    socket.join(`user:${userId}`); // lets us reach all of this user's tabs (e.g. when kicked)

    // Wrap handlers: errors go back to the sender only, never the whole room
    const on = (event, handler) => socket.on(event, async (payload = {}, ack) => {
      try {
        const result = await handler(payload);
        if (typeof ack === 'function') ack({ ok: true, data: result });
      } catch (err) {
        const error = { code: err.code || 'ERROR', message: err.status ? err.message : 'Something went wrong' };
        if (!err.status) console.error(`[socket ${event}]`, err);
        socket.emit('error', error);
        if (typeof ack === 'function') ack({ ok: false, error });
      }
    });

    on('join_room', async ({ roomId }) => {
      roomId = String(roomId || '');
      const state = await rooms.getRoomState(roomId, user._id); // throws if not a member / banned
      socket.join(roomId);
      if (!socket.data.rooms.has(roomId)) {
        socket.data.rooms.add(roomId);
        const profile = { userId, displayName: user.displayName, avatarUrl: user.avatarUrl };
        const firstTab = await presence.addConnection(roomId, profile);
        if (firstTab) socket.to(roomId).emit('member_joined', profile);
      }
      const members = await presence.getMembers(roomId);
      io.to(roomId).emit('members_updated', members);
      socket.emit('room_state', { ...state, members });
    });

    on('leave_room', async ({ roomId }) => leave(String(roomId || '')));

    on('add_song', async ({ roomId, song, trackData }) => rooms.addSong(roomId, user, song || trackData || {}));
    on('vote', async ({ roomId, itemId, queueItemId, value }) => rooms.vote(roomId, itemId || queueItemId, user, value));
    on('remove_song', async ({ roomId, itemId }) => rooms.removeSong(roomId, itemId, user));
    on('play_next', async ({ roomId }) => rooms.playNext(roomId, user));
    on('playback_control', async ({ roomId, action, positionMs }) => rooms.controlPlayback(roomId, user, { action, positionMs }));
    on('skip_song', async ({ roomId }) => rooms.playNext(roomId, user, { skipped: true }));
    on('clear_queue', async ({ roomId }) => rooms.clearQueue(roomId, user));
    on('kick_member', async ({ roomId, userId: target }) => rooms.kickMember(roomId, user, target));

    socket.on('disconnect', async () => {
      for (const roomId of socket.data.rooms) {
        await leave(roomId).catch((err) => console.error('presence cleanup failed:', err.message));
      }
    });

    async function leave(roomId) {
      if (!socket.data.rooms.has(roomId)) return;
      socket.data.rooms.delete(roomId);
      socket.leave(roomId);
      const gone = await presence.removeConnection(roomId, userId);
      if (gone) {
        io.to(roomId).emit('member_left', { userId });
        io.to(roomId).emit('members_updated', await presence.getMembers(roomId));
      }
    }
  });
}

module.exports = { initSocket };
