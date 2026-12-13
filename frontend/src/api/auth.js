import api from './client';

export const guestLogin = (displayName) => api.post('/auth/guest', { displayName }).then(r => r.data);
export const register   = (data)        => api.post('/auth/register', data).then(r => r.data);
export const login      = (data)        => api.post('/auth/login', data).then(r => r.data);
export const getMe      = ()            => api.get('/auth/me').then(r => r.data);
