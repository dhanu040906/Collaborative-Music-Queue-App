import api from './client';

export const createRoom    = (data)             => api.post('/api/rooms', data).then(r => r.data);
export const getRoomByCode = (code)             => api.get(`/api/rooms/code/${code}`).then(r => r.data);
export const getRoomById   = (id)               => api.get(`/api/rooms/${id}`).then(r => r.data);
export const joinRoom      = (id, password)     => api.post(`/api/rooms/${id}/join`, { password }).then(r => r.data);
export const deleteRoom    = (id)               => api.delete(`/api/rooms/${id}`).then(r => r.data);
export const playNext      = (id)               => api.post(`/api/rooms/${id}/next`).then(r => r.data);
export const skipSong      = (id)               => api.post(`/api/rooms/${id}/skip`).then(r => r.data);
export const kickMember    = (id, userId)       => api.post(`/api/rooms/${id}/kick/${userId}`).then(r => r.data);
export const getAnalytics  = (id)               => api.get(`/api/rooms/${id}/analytics`).then(r => r.data);
export const exportRoom    = (id, name)         => api.post(`/api/rooms/${id}/export`, { name }).then(r => r.data);
export const getMyRooms    = ()                 => api.get('/api/users/me/rooms').then(r => r.data);
