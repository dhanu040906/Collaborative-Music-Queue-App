import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { getMyRooms } from '../api/rooms';
import { listTransferJobs } from '../api/transfer';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import Navbar from '../components/Navbar';
import { usePlatformActions } from '../hooks/useTransfer';

const OAUTH_ERRORS = {
  spotify_denied: 'Spotify connection was cancelled',
  youtube_denied: 'YouTube connection was cancelled',
  spotify_not_configured: 'Spotify is not set up on the server yet (missing API credentials)',
  youtube_not_configured: 'YouTube is not set up on the server yet (missing API credentials)',
  invalid_state: 'That login link expired, please try again',
};

const PLATFORM_META = {
  spotify: {
    label:   'Spotify',
    icon:    '🎵',
    color:   '#1db954',
    colorDim:'rgba(29,185,84,0.15)',
    border:  'rgba(29,185,84,0.35)',
  },
  youtube: {
    label:   'YouTube Music',
    icon:    '▶️',
    color:   '#ff0000',
    colorDim:'rgba(255,0,0,0.1)',
    border:  'rgba(255,0,0,0.3)',
  },
};

export default function ProfilePage() {
  const { user, token, logout, login } = useAuth();
  const navigate = useNavigate();
  const [, setRefreshTick] = useState(0);
  const [searchParams, setSearchParams] = useSearchParams();

  // Show OAuth errors passed back as ?error=…
  useEffect(() => {
    const err = searchParams.get('error');
    if (err) {
      toast.error(OAUTH_ERRORS[err] || 'Something went wrong connecting your account');
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const { data: transfers = [] } = useQuery({
    queryKey: ['transfer-jobs'],
    queryFn: listTransferJobs,
    enabled: !!user && !user.isGuest,
    // keep refreshing while one is still running
    refetchInterval: (q) => (q.state.data?.some((t) => ['pending', 'running'].includes(t.status)) ? 3000 : false),
  });

  const { data: myRooms = [], isLoading: roomsLoading } = useQuery({
    queryKey: ['my-rooms'],
    queryFn: getMyRooms,
    enabled: !!user,
  });

  const refetchUser = async () => {
    // Re-fetch user from /auth/me and update context
    const { data } = await api.get('/auth/me');
    // login() preserves the token but updates the user object in context
    login(token, data);
    setRefreshTick(t => t + 1);
  };

  const { disconnect, disconnecting } = usePlatformActions(token, refetchUser);

  const handleLogout = () => { logout(); navigate('/'); };

  if (!user) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <button className="btn-primary" onClick={() => navigate('/')}>← Back to Home</button>
      </div>
    );
  }

  const connected = user.connectedPlatforms || {};

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <div style={{ maxWidth: 500, margin: '48px auto', padding: '0 20px' }} className="fade-in-up">

        {/* ── User Card ── */}
        <div className="glass" style={{ padding: 32, textAlign: 'center', marginBottom: 16 }}>
          <img
            src={user.avatarUrl}
            alt={user.displayName}
            style={{ width: 90, height: 90, borderRadius: '50%', border: '3px solid var(--accent)', marginBottom: 16, objectFit: 'cover' }}
            onError={e => e.target.style.display = 'none'}
          />
          <h1 style={{ margin: '0 0 6px', fontSize: '1.5rem', fontWeight: 800 }}>{user.displayName}</h1>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: 24 }}>
            {user.isGuest ? '👤 Guest User' : '🎵 Music User'}
            {user.email && <span style={{ marginLeft: 8 }}>· {user.email}</span>}
          </div>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button className="btn-ghost" onClick={() => navigate('/')}>🏠 Home</button>
            <button className="btn-ghost" onClick={() => navigate('/transfer')} disabled={user.isGuest} title={user.isGuest ? 'Guest accounts cannot transfer playlists' : undefined}>🔀 Transfer Playlist</button>
            <button className="btn-primary" onClick={handleLogout} style={{ background: 'var(--danger)' }}>
              🚪 Log Out
            </button>
          </div>
        </div>

        {/* ── Connected Platforms ── */}
        <div className="glass" style={{ padding: 24, marginBottom: 16 }}>
          <h2 style={{ margin: '0 0 16px', fontSize: '1rem', fontWeight: 700 }}>🔗 Connected Accounts</h2>
          {user.isGuest ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              Music account linking is unavailable for guest accounts. Create or sign in to a registered account to connect Spotify or YouTube Music.
            </div>
          ) : <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {Object.entries(PLATFORM_META).map(([key, meta]) => {
              const isConnected = !!connected[key];
              const isDisconnecting = disconnecting === key;
              return (
                <div key={key} style={{
                  display:      'flex',
                  alignItems:   'center',
                  gap:          12,
                  padding:      '12px 16px',
                  borderRadius: 12,
                  border:       isConnected ? `1px solid ${meta.border}` : '1px solid var(--border)',
                  background:   isConnected ? meta.colorDim : 'var(--bg-card)',
                  transition:   'all 0.2s',
                }}>
                  <span style={{ fontSize: 22, flexShrink: 0 }}>{meta.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{meta.label}</div>
                    <div style={{ fontSize: '0.75rem', color: isConnected ? meta.color : 'var(--text-muted)', marginTop: 2 }}>
                      {isConnected ? '✓ Connected' : 'Not connected'}
                    </div>
                  </div>
                  {isConnected ? (
                    <button
                      id={`disconnect-${key}`}
                      className="btn-ghost"
                      disabled={isDisconnecting}
                      onClick={() => disconnect(key)}
                      style={{ padding: '6px 14px', fontSize: '0.78rem', color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.3)' }}
                    >
                      {isDisconnecting ? 'Unlinking…' : 'Disconnect'}
                    </button>
                  ) : (
                    <button
                      id={`connect-${key}`}
                      className="btn-primary"
                      onClick={() => navigate(`/connect/${key}`)}
                      style={{ padding: '6px 16px', fontSize: '0.78rem', background: meta.color }}
                    >
                      Connect
                    </button>
                  )}
                </div>
              );
            })}
          </div>}

          {/* Transfer CTA if both connected */}
          {!user.isGuest && connected.spotify && connected.youtube && (
            <button
              id="go-to-transfer"
              className="btn-primary"
              onClick={() => navigate('/transfer')}
              style={{ width: '100%', marginTop: 16 }}
            >
              🔀 Transfer a Playlist Now
            </button>
          )}
        </div>

        {/* ── Recent Transfers ── */}
        {transfers.length > 0 && (
          <div className="glass" style={{ padding: 24, marginBottom: 16 }}>
            <h2 style={{ margin: '0 0 16px', fontSize: '1rem', fontWeight: 700 }}>🔀 Recent Transfers</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {transfers.map(t => {
                const running = ['pending', 'running'].includes(t.status);
                return (
                  <div key={t.id} id={`transfer-${t.id}`} style={{ padding: '10px 14px', borderRadius: 12, border: '1px solid var(--border)', background: 'var(--bg-card)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.88rem', fontWeight: 600 }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.destPlaylistName}</span>
                      <span style={{ flexShrink: 0, color: t.status === 'failed' ? 'var(--danger)' : t.status === 'done' ? 'var(--accent)' : 'var(--text-muted)' }}>
                        {running ? <><span className="spin" style={{ display: 'inline-block' }}>⟳</span> {t.processed}/{t.totalTracks || '?'}</> : t.status === 'done' ? `✓ ${t.transferred}/${t.totalTracks}` : '✕ failed'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      {PLATFORM_META[t.sourcePlatform]?.label} → {PLATFORM_META[t.destPlatform]?.label} · {new Date(t.createdAt).toLocaleString()}
                      {t.status === 'failed' && t.error && <div style={{ color: 'var(--danger)', marginTop: 2 }}>{t.error}</div>}
                      {t.playlistUrl && <> · <a href={t.playlistUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>Open playlist ↗</a></>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Room History ── */}
        <div className="glass" style={{ padding: 24, marginBottom: 16 }}>
          <h2 style={{ margin: '0 0 16px', fontSize: '1rem', fontWeight: 700 }}>🕘 Your Rooms</h2>
          {roomsLoading ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}><span className="spin">⟳</span> Loading…</div>
          ) : myRooms.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No rooms yet. Create or join one from the home page.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {myRooms.map(r => (
                <button
                  key={r.id}
                  id={`room-history-${r.joinCode}`}
                  onClick={() => r.isActive && !r.isBanned && navigate(`/room/${r.joinCode}`)}
                  disabled={!r.isActive || r.isBanned}
                  className="glass glass-hover"
                  style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', cursor: r.isActive && !r.isBanned ? 'pointer' : 'default', textAlign: 'left', color: 'var(--text-primary)', fontFamily: 'inherit', opacity: r.isActive ? 1 : 0.5 }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {r.name} {r.isOwner && <span title="You own this room">👑</span>} {r.hasPassword && <span title="Password protected">🔒</span>}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {r.joinCode} · {new Date(r.createdAt).toLocaleDateString()}
                      {!r.isActive && ' · closed'}{r.isBanned && ' · removed'}
                    </div>
                  </div>
                  <span className={`badge vibe-${r.vibe}`}>{r.vibe}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ── Tip ── */}
        <div className="glass" style={{ padding: 20, textAlign: 'center' }}>
          <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
            💡 Connect both platforms to transfer playlists between them!
          </div>
        </div>
      </div>
    </div>
  );
}
