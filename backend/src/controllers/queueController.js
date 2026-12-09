const rooms = require('../services/roomService');

// GET /api/rooms/:id/queue  — also returns nowPlaying and online members
exports.getQueue = async (req, res) => {
  const state = await rooms.getRoomState(req.params.id, req.user._id);
  res.json(state.queue);
};

// POST /api/rooms/:id/queue
exports.addSong = async (req, res) => {
  res.status(201).json(await rooms.addSong(req.params.id, req.user, req.body));
};

// DELETE /api/rooms/:id/queue/:itemId  (owner or the person who added it)
exports.removeSong = async (req, res) => {
  await rooms.removeSong(req.params.id, req.params.itemId, req.user);
  res.json({ message: 'Song removed', itemId: req.params.itemId });
};

// DELETE /api/rooms/:id/queue  (owner)
exports.clearQueue = async (req, res) => {
  await rooms.clearQueue(req.params.id, req.user);
  res.json({ message: 'Queue cleared' });
};

// PATCH /api/rooms/:id/queue/:itemId/vote  { value: 1 | -1 }
exports.vote = async (req, res) => {
  res.json(await rooms.vote(req.params.id, req.params.itemId, req.user, req.body.value));
};
