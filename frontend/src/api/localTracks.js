import api from './client';

export const searchLocalTracks = (q) =>
  api.get('/api/local-tracks/search', { params: { q } }).then((response) => response.data);
