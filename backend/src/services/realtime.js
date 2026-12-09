// Holds the Socket.io server so REST controllers can broadcast too.
let io = null;

const setIo = (server) => { io = server; };

/** Emit to everyone in a room (no-op before sockets are initialised). */
function toRoom(roomId, event, payload) {
  if (io) io.to(String(roomId)).emit(event, payload);
}

/** Emit to every open socket of one user. */
function toUser(userId, event, payload) {
  if (io) io.to(`user:${userId}`).emit(event, payload);
}

/** Make all of a user's sockets leave a room (used when kicked). */
function removeUserFromRoom(userId, roomId) {
  if (io) io.in(`user:${userId}`).socketsLeave(String(roomId));
}

/** Make every socket leave a room (used when the room is deleted). */
function closeRoom(roomId) {
  if (io) io.in(String(roomId)).socketsLeave(String(roomId));
}

module.exports = { setIo, toRoom, toUser, removeUserFromRoom, closeRoom };
