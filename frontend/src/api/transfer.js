import api from './client';

// List playlists from a connected platform
export const fetchPlaylists = (platform) =>
  api.get(`/api/transfer/playlists?platform=${platform}`).then(r => r.data);

// Preview tracks inside a playlist before transferring
export const fetchPlaylistTracks = (platform, playlistId) =>
  api.get(`/api/transfer/playlists/${playlistId}/tracks?platform=${platform}`).then(r => r.data);

// Start a transfer job → { id, status: 'pending', … } (runs in the background)
export const startTransfer = (payload) =>
  api.post('/api/transfer', payload).then(r => r.data);

// Progress / result of one transfer job
export const getTransferJob = (id) =>
  api.get(`/api/transfer/jobs/${id}`).then(r => r.data);

// Your 10 most recent transfers
export const listTransferJobs = () =>
  api.get('/api/transfer/jobs').then(r => r.data);

// Connect a platform (redirect flow — open in same window)
export const connectPlatform = (platform, token, returnTo = '/profile') => {
  const params = new URLSearchParams({ token, returnTo });
  window.location.href = `${import.meta.env.VITE_API_URL || 'http://localhost:3000'}/auth/${platform}?${params}`;
};

// Disconnect a platform
export const disconnectPlatform = (platform) =>
  api.delete(`/auth/disconnect/${platform}`).then(r => r.data);
