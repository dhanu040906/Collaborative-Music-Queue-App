import { useEffect, useState, useCallback, useRef } from 'react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';

/**
 * Live room state over Socket.io.
 *
 * @param {string|null} roomId  only connects once this is set (i.e. after joining via REST)
 * @param {object} handlers     { onKicked, onRoomClosed, onError }
 */
export function useRoomSocket(roomId, handlers = {}) {
  const { socket } = useSocket();
  const { user } = useAuth();
  const [queue, setRawQueue] = useState([]);
  const [playedQueue, setPlayedQueue] = useState([]);
  const [members, setMembers] = useState([]);
  const [nowPlaying, setNowPlaying] = useState(null);
  const [playback, setPlayback] = useState({ isPlaying: false, positionMs: 0, startedAt: null });
  const [ready, setReady] = useState(false);
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  // Broadcasts carry each item's votes; work out this user's own vote locally.
  const userId = user?.id;
  const withMyVote = useCallback((items) => items.map((item) => ({
    ...item,
    myVote: item.votes?.find((v) => v.userId === String(userId))?.value ?? item.myVote ?? 0,
  })), [userId]);
  const setQueue = useCallback((items) => setRawQueue(withMyVote(items || [])), [withMyVote]);

  useEffect(() => {
    if (!socket || !roomId || !userId) return;

    const join = () => socket.emit('join_room', { roomId });
    const listeners = {
      room_state:      (s) => {
        setQueue(s.queue);
        setPlayedQueue(s.playedQueue || []);
        setMembers(s.members || []);
        setNowPlaying(s.nowPlaying || null);
        setPlayback(s.playback || { isPlaying: false, positionMs: 0, startedAt: null });
        setReady(true);
      },
      queue_reordered: (q) => setQueue(q),
      played_queue_updated: (items) => setPlayedQueue(items || []),
      members_updated: (m) => setMembers(m),
      now_playing:     (item) => setNowPlaying(item),
      playback_state:  (state) => setPlayback(state || { isPlaying: false, positionMs: 0, startedAt: null }),
      kicked:          (p) => handlersRef.current.onKicked?.(p),
      room_closed:     (p) => handlersRef.current.onRoomClosed?.(p),
      error:           (e) => handlersRef.current.onError?.(e),
      connect:         join, // re-join automatically after a reconnect / server restart
    };
    Object.entries(listeners).forEach(([ev, fn]) => socket.on(ev, fn));
    if (socket.connected) join();

    return () => {
      Object.entries(listeners).forEach(([ev, fn]) => socket.off(ev, fn));
      socket.emit('leave_room', { roomId });
      setReady(false);
    };
  }, [socket, roomId, userId, setQueue]);

  // Emit with an acknowledgement; resolves with data or rejects with { code, message }.
  const emit = useCallback((event, payload) => new Promise((resolve, reject) => {
    if (!socket?.connected) return reject({ message: 'Not connected, retrying…' });
    socket.emit(event, { roomId, ...payload }, (res) => (res?.ok ? resolve(res.data) : reject(res?.error || {})));
  }), [socket, roomId]);

  return {
    queue, playedQueue, members, nowPlaying, playback, ready,
    addSong:    (song) => emit('add_song', { song }),
    vote:       (itemId, value) => emit('vote', { itemId, value }),
    removeSong: (itemId) => emit('remove_song', { itemId }),
    playNext:   () => emit('play_next'),
    controlPlayback: (action, positionMs) => emit('playback_control', { action, positionMs }),
    skip:       () => emit('skip_song'),
    clearQueue: () => emit('clear_queue'),
    kick:       (targetId) => emit('kick_member', { userId: targetId }),
  };
}
