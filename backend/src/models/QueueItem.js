const mongoose = require('mongoose');

// Votes are embedded directly on each queue item for fast access
const voteSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  value:  { type: Number, enum: [-1, 1], required: true },
}, { _id: false });

const STATUSES = ['queued', 'playing', 'played', 'skipped'];

const queueItemSchema = new mongoose.Schema({
  roomId:         { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
  addedBy:        { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  source:         { type: String, enum: ['spotify', 'demo', 'local'], default: 'spotify' },
  spotifyTrackId: { type: String, required: true },
  audioUrl:       { type: String, default: '' },
  title:          { type: String, required: true },
  artist:         { type: String, required: true },
  albumArt:       { type: String, default: '' },
  durationMs:     { type: Number, default: 0 },
  voteCount:      { type: Number, default: 0 },
  votes:          [voteSchema],
  status:         { type: String, enum: STATUSES, default: 'queued' },
}, { timestamps: true });

// Duplicate detection enforced by the database (two people adding the same song at once).
queueItemSchema.index({ roomId: 1, spotifyTrackId: 1 }, { unique: true });
// The sorted-queue query
queueItemSchema.index({ roomId: 1, status: 1, voteCount: -1, createdAt: 1 });

module.exports = mongoose.model('QueueItem', queueItemSchema);
