const mongoose = require('mongoose');

const VIBES = ['chill', 'hype', 'study', 'party', 'road-trip'];

const roomSchema = new mongoose.Schema({
  name:         { type: String, required: true, trim: true, maxlength: 60 },
  joinCode:     { type: String, required: true, unique: true, uppercase: true },
  ownerId:      { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  isActive:     { type: Boolean, default: true },
  vibe:         { type: String, enum: VIBES, default: 'chill' },
  passwordHash: { type: String, default: null, select: false },   // null = open room
  nowPlayingId: { type: mongoose.Schema.Types.ObjectId, ref: 'QueueItem', default: null },
  playbackIsPlaying: { type: Boolean, default: false },
  playbackPositionMs: { type: Number, default: 0 },
  playbackStartedAt: { type: Date, default: null },
  // Everyone who has ever joined (powers "room history" on the profile page)
  memberIds:    [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
  // Users the owner kicked; they can't rejoin
  bannedIds:    [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
}, { timestamps: true });

roomSchema.statics.VIBES = VIBES;

module.exports = mongoose.model('Room', roomSchema);
