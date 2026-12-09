/**
 * presence.js — who is online in each room.
 *
 * Counts *connections* per user, not users, so a person with the room open in
 * two tabs only "leaves" when the last tab closes.
 *
 * Keys (expire after 24h of inactivity):
 *   room:{roomId}:conns     hash  userId -> open socket count
 *   room:{roomId}:profiles  hash  userId -> JSON { userId, displayName, avatarUrl }
 */
const store = require('./cache');

const TTL = 24 * 60 * 60;
const connsKey = (roomId) => `room:${roomId}:conns`;
const profilesKey = (roomId) => `room:${roomId}:profiles`;

/** Returns true if this is the user's first open connection in the room. */
async function addConnection(roomId, profile) {
  const count = await store.hincrby(connsKey(roomId), profile.userId, 1);
  await store.hset(profilesKey(roomId), profile.userId, JSON.stringify(profile));
  await Promise.all([store.expire(connsKey(roomId), TTL), store.expire(profilesKey(roomId), TTL)]);
  return Number(count) === 1;
}

/** Returns true if the user has no connections left in the room. */
async function removeConnection(roomId, userId) {
  const count = Number(await store.hincrby(connsKey(roomId), userId, -1));
  if (count <= 0) {
    await store.hdel(connsKey(roomId), userId);
    await store.hdel(profilesKey(roomId), userId);
    return true;
  }
  return false;
}

/** Force-remove a user (used when kicked). */
async function removeUser(roomId, userId) {
  await store.hdel(connsKey(roomId), userId);
  await store.hdel(profilesKey(roomId), userId);
}

async function getMembers(roomId) {
  const [conns, profiles] = await Promise.all([store.hgetall(connsKey(roomId)), store.hgetall(profilesKey(roomId))]);
  return Object.keys(conns || {})
    .filter((id) => Number(conns[id]) > 0 && profiles[id])
    .map((id) => JSON.parse(profiles[id]));
}

async function clearRoom(roomId) {
  await store.del(connsKey(roomId), profilesKey(roomId));
}

/**
 * Called once at startup. Socket connections don't survive a restart, so any
 * counts left in Redis are stale; clients re-send join_room when they reconnect.
 */
async function resetAll() {
  await store.delPattern('room:*:conns');
  await store.delPattern('room:*:profiles');
}

module.exports = { resetAll, addConnection, removeConnection, removeUser, getMembers, clearRoom };
