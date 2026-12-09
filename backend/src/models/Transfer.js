const mongoose = require('mongoose');

// One playlist transfer job (runs in the background; the client polls or listens on the socket).
const transferSchema = new mongoose.Schema({
  userId:           { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  sourcePlatform:   { type: String, enum: ['spotify', 'youtube'], required: true },
  sourcePlaylistId: { type: String, required: true },
  destPlatform:     { type: String, enum: ['spotify', 'youtube'], required: true },
  destPlaylistName: { type: String, required: true },
  status:           { type: String, enum: ['pending', 'running', 'done', 'failed'], default: 'pending', index: true },
  phase:            { type: String, default: 'queued' },   // reading | matching | creating | adding | finished
  totalTracks:      { type: Number, default: 0 },
  processed:        { type: Number, default: 0 },          // tracks searched so far
  transferred:      { type: Number, default: 0 },
  failed:           { type: Number, default: 0 },
  failedTracks:     [{ title: String, artist: String, reason: String, _id: false }],
  playlistUrl:      { type: String, default: null },
  error:            { type: String, default: null },
  errorCode:        { type: String, default: null },
  finishedAt:       { type: Date, default: null },
}, { timestamps: true });

module.exports = mongoose.model('Transfer', transferSchema);
