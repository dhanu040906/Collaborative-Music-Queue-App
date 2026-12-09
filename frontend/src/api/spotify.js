import api from './client';

export const searchTracks = (q) => api.get('/api/spotify/search', { params: { q } }).then(r => r.data);

/** { spotify: boolean, youtube: boolean } — which integrations the server has credentials for. */
export const getIntegrationStatus = () => api.get('/api/spotify/status').then(r => r.data);
