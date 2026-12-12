const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');

// Vite serves these files from /audio/<filename> while running the frontend.
const AUDIO_DIR = path.resolve(__dirname, '../../../frontend/public/audio');
const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac']);

function titleFromFilename(filename) {
  return path.basename(filename, path.extname(filename))
    .replace(/^\[iSongs\.info\]_?/i, '')
    .replace(/^\d{1,3}[_-]+/, '')
    .replace(/\s*\((?:\d+|MP3[^)]*)\)\s*$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim() || path.basename(filename);
}

function toTrack(filename) {
  const id = `local_${crypto.createHash('sha256').update(filename).digest('hex').slice(0, 32)}`;
  return {
    spotifyTrackId: id, // stable queue key; source identifies this as a local file
    source: 'local',
    title: titleFromFilename(filename),
    artist: 'Local audio',
    albumArt: '',
    durationMs: 0, // read by the browser when the track is played
    audioUrl: `/audio/${encodeURIComponent(filename)}`,
  };
}

async function readTracks() {
  let entries;
  try {
    entries = await fs.readdir(AUDIO_DIR, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  return entries
    .filter((entry) => entry.isFile() && AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase()))
    .map((entry) => toTrack(entry.name));
}

async function search(rawQuery) {
  const query = String(rawQuery || '').trim().toLowerCase();
  if (!query) return [];
  const words = query.split(/\s+/).filter(Boolean);
  const tracks = await readTracks();
  return tracks
    .filter((track) => words.every((word) => track.title.toLowerCase().includes(word)))
    .sort((a, b) => a.title.localeCompare(b.title))
    .slice(0, 20);
}

async function findById(id) {
  const tracks = await readTracks();
  return tracks.find((track) => track.spotifyTrackId === id) || null;
}

module.exports = { AUDIO_DIR, search, findById };
