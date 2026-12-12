const { z } = require('zod');
const Room = require('../models/Room');

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');

module.exports = {
  guest: z.object({ displayName: z.string().trim().max(40).optional() }),

  register: z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    displayName: z.string().trim().min(1).max(40),
  }),

  login: z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(1).max(100),
  }),

  createRoom: z.object({
    name: z.string().trim().min(1).max(60),
    vibe: z.enum(Room.VIBES).optional(),
    password: z.string().min(4, 'Room password must be at least 4 characters').max(50).optional().or(z.literal('').transform(() => undefined)),
  }),

  joinRoom: z.object({ password: z.string().max(50).optional() }),

  addSong: z.object({
    spotifyTrackId: z.string().min(1).max(64),
    source: z.enum(['spotify', 'demo', 'local']).optional(),
    title: z.string().min(1).max(200),
    artist: z.string().min(1).max(200),
    albumArt: z.string().url().optional().or(z.literal('')),
    durationMs: z.number().int().nonnegative().optional(),
  }),

  vote: z.object({ value: z.union([z.literal(1), z.literal(-1)]) }),

  playbackControl: z.object({
    action: z.enum(['play', 'pause', 'seek']),
    positionMs: z.number().int().nonnegative().max(24 * 60 * 60 * 1000).optional(),
  }),

  exportRoom: z.object({ name: z.string().trim().min(1).max(100).optional() }),

  objectId,
};
