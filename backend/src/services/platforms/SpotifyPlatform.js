/**
 * SpotifyPlatform — adapter for the Spotify Web API.
 * Implements the standard platform interface used by transferService.js:
 *   getUserPlaylists(user)
 *   getPlaylistTracks(user, playlistId)
 *   searchTrack(user, title, artist)
 *   createPlaylist(user, name)
 *   addTracksToPlaylist(user, playlistId, trackIds[])
 *
 * Token refresh and 429 retries are handled by spotifyService.userRequest.
 * Uses the February 2026 endpoints (/playlists/{id}/items).
 */
const spotify = require('../spotifyService');

/**
 * Returns the user's Spotify playlists.
 * @returns {Array<{ id, name, trackCount, thumbnailUrl, platform }>}
 */
async function getUserPlaylists(user) {
  const items = [];
  let url = '/me/playlists?limit=50';
  while (url) {
    const data = await spotify.userRequest(user, { url });
    items.push(...data.items.filter(Boolean));
    url = data.next || null;
  }
  return items.map((pl) => ({
    id:           pl.id,
    name:         pl.name,
    // "tracks" was renamed to "items" in 2026; support both shapes
    trackCount:   pl.items?.total ?? pl.tracks?.total ?? 0,
    thumbnailUrl: pl.images?.[0]?.url || null,
    platform:     'spotify',
  }));
}

/**
 * Returns all tracks from a Spotify playlist the user owns or collaborates on.
 * @returns {Array<{ title, artist, durationMs, thumbnailUrl, platformTrackId }>}
 */
async function getPlaylistTracks(user, playlistId) {
  const tracks = [];
  let url = `/playlists/${playlistId}/items?limit=100`;
  while (url) {
    const data = await spotify.userRequest(user, { url });
    for (const entry of data.items || []) {
      const track = entry.item ?? entry.track; // field renamed in 2026
      if (!track || track.is_local || track.type === 'episode') continue;
      tracks.push({
        platformTrackId: track.id,
        title:           track.name,
        artist:          track.artists.map((a) => a.name).join(', '),
        durationMs:      track.duration_ms,
        thumbnailUrl:    track.album?.images?.[0]?.url || null,
      });
    }
    url = data.next || null;
  }
  return tracks;
}

/**
 * Searches Spotify for a track by title + artist.
 * @returns {{ platformTrackId, title, artist, url } | null}
 */
async function searchTrack(user, title, artist) {
  try {
    const q = artist ? `track:${title} artist:${artist}` : title;
    const data = await spotify.userRequest(user, { url: '/search', params: { q, type: 'track', limit: 1 } });
    const track = data.tracks?.items?.[0];
    if (!track) return null;
    return {
      platformTrackId: `spotify:track:${track.id}`,
      title:           track.name,
      artist:          track.artists.map((a) => a.name).join(', '),
      url:             track.external_urls.spotify,
    };
  } catch {
    return null;
  }
}

/**
 * Creates a new private Spotify playlist for the user.
 * @returns {{ platformPlaylistId, url }}
 */
async function createPlaylist(user, name) {
  const data = await spotify.createPlaylist(user, name, 'Created by MusicCollab Transfer');
  return { platformPlaylistId: data.id, url: data.external_urls?.spotify };
}

/**
 * Adds tracks (as Spotify URIs) to a playlist. Max 100 per request.
 * @param {string[]} trackIds — array of "spotify:track:{id}" URIs
 * @returns {{ added: number, failed: number }}
 */
const addTracksToPlaylist = (user, playlistId, trackIds) =>
  spotify.addItemsToPlaylist(user, playlistId, trackIds);

module.exports = {
  name: 'spotify',
  getUserPlaylists,
  getPlaylistTracks,
  searchTrack,
  createPlaylist,
  addTracksToPlaylist,
};
