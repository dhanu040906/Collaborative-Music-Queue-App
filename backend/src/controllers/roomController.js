const rooms = require('../services/roomService');

// POST /api/rooms
exports.createRoom = async (req, res) => {
  res.status(201).json(await rooms.createRoom(req.user, req.body));
};

// GET /api/rooms/code/:joinCode
exports.getRoomByJoinCode = async (req, res) => {
  res.json(await rooms.getRoomByCode(req.params.joinCode, req.user._id));
};

// GET /api/rooms/:id
exports.getRoomById = async (req, res) => {
  res.json(await rooms.getRoomById(req.params.id, req.user._id));
};

// POST /api/rooms/:id/join  { password? }
exports.joinRoom = async (req, res) => {
  res.json(await rooms.joinRoom(req.params.id, req.user, req.body.password));
};

// DELETE /api/rooms/:id  (owner)
exports.deleteRoom = async (req, res) => {
  await rooms.deleteRoom(req.params.id, req.user);
  res.json({ message: 'Room closed' });
};

// POST /api/rooms/:id/next  (owner) — advance "now playing"
exports.playNext = async (req, res) => {
  res.json({ nowPlaying: await rooms.playNext(req.params.id, req.user) });
};

// POST /api/rooms/:id/skip  (owner) — like next, but marks the current song skipped
exports.skip = async (req, res) => {
  res.json({ nowPlaying: await rooms.playNext(req.params.id, req.user, { skipped: true }) });
};

// POST /api/rooms/:id/kick/:userId  (owner)
exports.kick = async (req, res) => {
  await rooms.kickMember(req.params.id, req.user, req.params.userId);
  res.json({ message: 'Member removed' });
};

// GET /api/rooms/:id/analytics
exports.analytics = async (req, res) => {
  res.json(await rooms.getAnalytics(req.params.id, req.user._id));
};

// POST /api/rooms/:id/export  { name? }
exports.exportToSpotify = async (req, res) => {
  res.json(await rooms.exportToSpotify(req.params.id, req.user, req.body.name));
};

// GET /api/users/me/rooms
exports.myRooms = async (req, res) => {
  res.json(await rooms.getUserRooms(req.user._id));
};
