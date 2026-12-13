import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useRoomSocket } from '../hooks/useRoomSocket';
import { getRoomByCode, joinRoom, deleteRoom, exportRoom } from '../api/rooms';
import { errorMessage } from '../utils/formatDuration';
import Navbar from '../components/Navbar';
import SongSearch from '../components/SongSearch';
import QueueList from '../components/QueueList';
import MemberList from '../components/MemberList';
import NowPlaying from '../components/NowPlaying';
import OwnerControls from '../components/OwnerControls';
import RoomAnalytics from '../components/RoomAnalytics';
import { rememberRoom } from '../utils/returnTo';

function Centered({ children }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16, padding: 24, textAlign: 'center' }}>
      {children}
    </div>
  );
}

export default function RoomPage() {
  const { code }    = useParams();
  const navigate    = useNavigate();
  const queryClient = useQueryClient();
  const { user, isLoggedIn, loading: authLoading } = useAuth();
  const [password, setPassword] = useState('');
  const [joinedRoomId, setJoinedRoomId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [showStats, setShowStats] = useState(false);

  // Not logged in → go home, then come back here after signing in
  useEffect(() => {
    if (!authLoading && !isLoggedIn) {
      rememberRoom(code);
      navigate('/');
    }
  }, [authLoading, isLoggedIn, navigate, code]);

  const { data: room, isLoading: roomLoading, error: roomError } = useQuery({
    queryKey: ['room', code],
    queryFn:  () => getRoomByCode(code),
    enabled:  !!code && isLoggedIn,
    retry: (count, err) => err?.response?.status !== 404 && count < 1,
  });

  const joinMutation = useMutation({
    mutationFn: (pw) => joinRoom(room.id, pw),
    onSuccess: (r) => { setJoinedRoomId(r.id); queryClient.setQueryData(['room', code], r); },
    onError: (err) => toast.error(errorMessage(err, 'Could not join room')),
  });

  // Members and open rooms join automatically; password rooms wait for the form
  useEffect(() => {
    if (!room || joinedRoomId || room.isBanned || joinMutation.isPending || joinMutation.isError) return;
    if (room.isMember || room.isOwner || !room.hasPassword) joinMutation.mutate(undefined);
  }, [room]); // eslint-disable-line react-hooks/exhaustive-deps

  const live = useRoomSocket(joinedRoomId, {
    onKicked:     () => { toast.error('You were removed from this room'); navigate('/'); },
    onRoomClosed: () => { toast('The owner closed this room', { icon: '🚪' }); navigate('/'); },
  });
  const { queue, playedQueue, members, nowPlaying, playback } = live;
  const isOwner = !!room?.isOwner;

  // Run an action, show errors as toasts, block double clicks
  const act = async (fn, success) => {
    setBusy(true);
    try {
      await fn();
      if (success) toast.success(success);
    } catch (err) {
      toast.error(err?.message && !err.response ? err.message : errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const exportMutation = useMutation({
    mutationFn: () => exportRoom(room.id),
    onSuccess: (r) => {
      toast.success(`Exported ${r.added} songs to Spotify${r.skipped ? ` (${r.skipped} demo songs skipped)` : ''}`);
      if (r.playlistUrl) window.open(r.playlistUrl, '_blank', 'noopener');
    },
    onError: (err) => {
      const codeName = err.response?.data?.code;
      if (codeName === 'PLATFORM_NOT_CONNECTED' || codeName === 'SPOTIFY_RECONNECT') {
        toast.error('Connect Spotify on your profile page first');
      } else toast.error(errorMessage(err, 'Export failed'));
    },
  });

  // Not logged in (redirecting), still loading, or mid-join: never render without room data
  if (authLoading || !isLoggedIn || roomLoading || (!room && !roomError) || (room && !joinedRoomId && joinMutation.isPending)) {
    return (
      <Centered>
        <span style={{ fontSize: 32, color: 'var(--text-muted)' }} className="spin">⟳</span>
        <div style={{ color: 'var(--text-muted)' }}>Loading room…</div>
      </Centered>
    );
  }

  if (roomError) {
    return (
      <Centered>
        <div style={{ fontSize: 48 }}>😕</div>
        <div style={{ fontWeight: 700, fontSize: '1.25rem' }}>Room not found</div>
        <div style={{ color: 'var(--text-muted)' }}>The code <strong>{code}</strong> doesn't match any active room.</div>
        <button className="btn-primary" onClick={() => navigate('/')}>← Back to Home</button>
      </Centered>
    );
  }

  if (room?.isBanned) {
    return (
      <Centered>
        <div style={{ fontSize: 48 }}>🚫</div>
        <div style={{ fontWeight: 700, fontSize: '1.25rem' }}>You were removed from this room</div>
        <button className="btn-primary" onClick={() => navigate('/')}>← Back to Home</button>
      </Centered>
    );
  }

  if (room && !joinedRoomId) {
    // Password-protected room (or a failed join we can retry)
    return (
      <Centered>
        <div className="glass fade-in-up" style={{ padding: 28, width: '100%', maxWidth: 380 }}>
          <div style={{ fontSize: 36, marginBottom: 8 }}>🔒</div>
          <h2 style={{ margin: '0 0 4px', fontSize: '1.2rem' }}>{room.name}</h2>
          <p style={{ margin: '0 0 18px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            {room.hasPassword ? 'This room is password protected.' : 'Could not join this room.'}
          </p>
          <form onSubmit={(e) => { e.preventDefault(); joinMutation.mutate(password); }}>
            {room.hasPassword && (
              <input
                id="room-password-input"
                className="input"
                type="password"
                placeholder="Room password"
                autoFocus
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={{ marginBottom: 12 }}
              />
            )}
            <button id="btn-submit-room-password" className="btn-primary" style={{ width: '100%' }} disabled={joinMutation.isPending || (room.hasPassword && !password)}>
              {joinMutation.isPending ? 'Joining…' : 'Join room'}
            </button>
          </form>
          <button className="btn-ghost" style={{ width: '100%', marginTop: 10 }} onClick={() => navigate('/')}>Cancel</button>
        </div>
      </Centered>
    );
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <Navbar room={room} />

      <div className="room-grid" style={{ flex: 1, display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 300px', gap: 20, maxWidth: 1200, width: '100%', margin: '0 auto', padding: '24px 20px', alignItems: 'start' }}>

        {/* LEFT: Search + Queue */}
        <div className="room-left" style={{ minWidth: 0 }}>
          <div className="glass room-search-card" style={{ padding: 20, marginBottom: 20, position: 'relative', zIndex: 2 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: '1rem', fontWeight: 700, color: 'var(--text-muted)' }}>🔍 Add a Song</h2>
            <SongSearch onAdd={(track) => act(() => live.addSong(track), `"${track.title}" added to queue 🎵`)} />
          </div>

          <div className="glass room-queue-card" style={{ padding: 20, position: 'relative', zIndex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, gap: 8, flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '1rem', fontWeight: 700 }}>
                🎵 Queue <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.85rem' }}>({queue.length} songs)</span>
              </h2>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-faint)' }}>
                {live.ready ? 'Vote to reorder' : <><span className="spin">⟳</span> Connecting…</>}
              </span>
            </div>
            <QueueList
              queue={queue}
              playedQueue={playedQueue}
              onVote={(itemId, value) => act(() => live.vote(itemId, value))}
              onRemove={(itemId) => act(() => live.removeSong(itemId), 'Song removed')}
              isOwner={isOwner}
            />
          </div>
        </div>

        {/* RIGHT: Now Playing, members, owner tools */}
        <div className="room-side" style={{ display: 'flex', flexDirection: 'column', gap: 16, position: 'sticky', top: 80 }}>
          <div className="glass room-now-playing" style={{ padding: 20 }}>
            <NowPlaying
              song={nowPlaying}
              upNext={queue[0]}
              isOwner={isOwner}
              busy={busy}
              playback={playback}
              onNext={() => act(live.playNext)}
              onPlaybackControl={(action, positionMs) => act(() => live.controlPlayback(action, positionMs))}
              onEnded={() => act(live.playNext)}
            />
          </div>

          <div className="glass room-members-card" style={{ padding: 20 }}>
            <MemberList
              members={members}
              ownerId={room?.ownerId}
              currentUserId={user?.id}
              isOwner={isOwner}
              onKick={(m) => window.confirm(`Remove ${m.displayName} from the room? They won't be able to rejoin.`)
                && act(() => live.kick(m.userId), `${m.displayName} was removed`)}
            />
          </div>

          {isOwner && (
            <div className="glass room-owner-controls" style={{ padding: 20 }}>
              <OwnerControls
                busy={busy}
                hasNowPlaying={!!nowPlaying}
                queueLength={queue.length}
                onSkip={() => act(live.skip)}
                onClear={() => act(live.clearQueue, 'Queue cleared')}
                onDelete={() => act(async () => { await deleteRoom(room.id); navigate('/'); }, 'Room closed')}
              />
            </div>
          )}

          <div className="glass room-actions" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {!user?.isGuest && (
              <button id="btn-export" className="btn-ghost" onClick={() => exportMutation.mutate()} disabled={exportMutation.isPending}>
                {exportMutation.isPending ? <><span className="spin">⟳</span> Exporting…</> : '💾 Export to Spotify'}
              </button>
            )}
            <button id="btn-toggle-stats" className="btn-ghost" onClick={() => setShowStats((s) => !s)}>
              📊 {showStats ? 'Hide' : 'Show'} room stats
            </button>
            {showStats && <div style={{ marginTop: 8 }}><RoomAnalytics roomId={room.id} /></div>}
          </div>

          <div className="glass room-invite" style={{ padding: 16, textAlign: 'center' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em' }}>Invite Friends</div>
            <div
              id="join-code-copy"
              onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/room/${room.joinCode}`); toast.success('Invite link copied!'); }}
              style={{ fontSize: '1.8rem', fontWeight: 800, letterSpacing: '0.18em', color: 'var(--accent)', cursor: 'pointer', userSelect: 'none' }}
            >{room?.joinCode}</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-faint)', marginTop: 4 }}>
              Click to copy invite link{room.hasPassword ? ' · password protected 🔒' : ''}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 820px) {
          .room-grid { grid-template-columns: minmax(0,1fr) !important; padding: 16px !important; }
          .room-left, .room-side { display: contents !important; }
          .room-search-card { grid-row: 1; margin-bottom: 0 !important; }
          .room-now-playing { grid-row: 2; }
          .room-members-card { grid-row: 3; }
          .room-owner-controls { grid-row: 4; }
          .room-actions { grid-row: 5; }
          .room-invite { grid-row: 6; }
          .room-queue-card { grid-row: 7; }
        }
      `}</style>
    </div>
  );
}
