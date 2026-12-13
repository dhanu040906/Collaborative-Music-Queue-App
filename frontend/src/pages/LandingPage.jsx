import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { createRoom, getRoomByCode } from '../api/rooms';
import { guestLogin, login as emailLogin, register } from '../api/auth';
import { getIntegrationStatus } from '../api/spotify';
import { errorMessage } from '../utils/formatDuration';
import { takeReturnTo } from '../utils/returnTo';

const VIBES = [
  { value: 'chill',     label: '🌊 Chill',      desc: 'Laid-back vibes' },
  { value: 'hype',      label: '🔥 Hype',        desc: 'High energy' },
  { value: 'study',     label: '📚 Study',       desc: 'Focus mode' },
  { value: 'party',     label: '🎉 Party',       desc: 'Let\'s go!' },
  { value: 'road-trip', label: '🚗 Road Trip',   desc: 'Miles of music' },
];

export default function LandingPage() {
  const navigate  = useNavigate();
  const { login, isLoggedIn, user } = useAuth();

  const [guestName, setGuestName]   = useState('');
  const [roomName,  setRoomName]    = useState('');
  const [vibe,      setVibe]        = useState('chill');
  const [joinCode,  setJoinCode]    = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [tab,       setTab]         = useState('join'); // 'join' | 'create'
  const [authMode,  setAuthMode]    = useState('guest'); // 'guest' | 'login' | 'register'
  const [email,     setEmail]       = useState('');
  const [password,  setPassword]    = useState('');
  const [integrations, setIntegrations] = useState({ spotify: false, youtube: false });

  useEffect(() => { getIntegrationStatus().then(setIntegrations).catch(() => {}); }, []);
  useEffect(() => {
    const error = new URLSearchParams(window.location.search).get('error');
    if (!error) return;
    const messages = {
      spotify_denied: 'Spotify connection was cancelled.',
      youtube_denied: 'YouTube connection was cancelled.',
      spotify_not_configured: 'Spotify is not configured on the server yet.',
      youtube_not_configured: 'YouTube is not configured on the server yet.',
    };
    toast.error(messages[error] || 'Could not connect that music account.');
    window.history.replaceState(window.history.state, '', window.location.pathname);
  }, []);

  const connectedPlatforms = user?.connectedPlatforms || {};
  const canLinkMusicAccounts = isLoggedIn && !user?.isGuest;

  const onSignedIn = ({ token, user: u }) => {
    login(token, u);
    toast.success(`Welcome, ${u.displayName}! 👋`);
    // Came here from an invite link? Go back to that room.
    const returnTo = takeReturnTo();
    if (returnTo) navigate(returnTo);
  };

  // Guest login mutation
  const guestMutation = useMutation({
    mutationFn: (name) => guestLogin(name),
    onSuccess: onSignedIn,
    onError: (err) => toast.error(errorMessage(err, 'Could not sign in. Try again.')),
  });

  // Email login / register
  const emailMutation = useMutation({
    mutationFn: () => authMode === 'register'
      ? register({ email, password, displayName: guestName.trim() || email.split('@')[0] })
      : emailLogin({ email, password }),
    onSuccess: onSignedIn,
    onError: (err) => {
      const details = err.response?.data?.details;
      toast.error(details ? Object.values(details).flat()[0] : errorMessage(err, 'Could not sign in'));
    },
  });

  // Create room mutation
  const createMutation = useMutation({
    mutationFn: () => createRoom({ name: roomName.trim() || 'My Collab Room', vibe, password: roomPassword || undefined }),
    onSuccess: (room) => { toast.success(`Room "${room.name}" created!`); navigate(`/room/${room.joinCode}`); },
    onError: (err) => {
      const details = err.response?.data?.details;
      toast.error(details ? Object.values(details).flat()[0] : errorMessage(err, 'Failed to create room'));
    },
  });

  // Join room mutation
  const joinMutation = useMutation({
    mutationFn: () => getRoomByCode(joinCode.trim().toUpperCase()),
    onSuccess: (room) => { navigate(`/room/${room.joinCode}`); },
    onError: () => toast.error('Room not found. Check the code!'),
  });

  const handleGuest = () => {
    if (guestMutation.isPending) return;
    guestMutation.mutate(guestName.trim());
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', position: 'relative', overflow: 'hidden' }}>
      {/* Background glows */}
      <div style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
        <div style={{ position: 'absolute', top: '-10%', left: '20%', width: 600, height: 600, borderRadius: '50%', background: 'radial-gradient(circle, rgba(29,185,84,0.12) 0%, transparent 70%)' }} />
        <div style={{ position: 'absolute', bottom: '-5%', right: '15%', width: 500, height: 500, borderRadius: '50%', background: 'radial-gradient(circle, rgba(124,58,237,0.12) 0%, transparent 70%)' }} />
      </div>

      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: 480 }} className="fade-in-up">
        {/* Hero */}
        <div style={{ textAlign: 'center', marginBottom: 40 }}>
          <div style={{ fontSize: 56, marginBottom: 12, animation: 'bop 2s ease-in-out infinite' }}>🎵</div>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 800, margin: 0, lineHeight: 1.1 }}>
            <span className="gradient-text">MusicCollab</span>
          </h1>
          <p style={{ color: 'var(--text-muted)', marginTop: 10, fontSize: '1rem' }}>
            The democratic DJ booth. Add songs, vote, vibe together.
          </p>
        </div>

        {/* Auth / Welcome */}
        {!isLoggedIn ? (
          <div className="glass" style={{ padding: 28, marginBottom: 24 }}>
            <h2 style={{ margin: '0 0 14px', fontSize: '1rem', fontWeight: 600, color: 'var(--text-muted)' }}>👤 Who are you?</h2>
            <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
              {[['guest', 'Guest'], ['login', 'Log in'], ['register', 'Sign up']].map(([m, label]) => (
                <button key={m} id={`auth-mode-${m}`} onClick={() => setAuthMode(m)} className="btn-ghost" style={{
                  flex: 1, padding: '7px 10px', fontSize: '0.8rem',
                  borderColor: authMode === m ? 'var(--accent)' : 'var(--border)',
                  color: authMode === m ? 'var(--accent)' : 'var(--text-muted)',
                }}>{label}</button>
              ))}
            </div>

            {authMode === 'guest' ? (
              <>
                <input
                  id="guest-name"
                  className="input"
                  placeholder="Your display name (optional)"
                  value={guestName}
                  onChange={e => setGuestName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleGuest()}
                  style={{ marginBottom: 12 }}
                />
                <button
                  id="btn-guest-login"
                  className="btn-primary"
                  style={{ width: '100%' }}
                  onClick={handleGuest}
                  disabled={guestMutation.isPending}
                >
                  {guestMutation.isPending ? <span className="spin">⟳</span> : '✨'}&nbsp;
                  {guestMutation.isPending ? 'Signing in…' : 'Continue as Guest'}
                </button>
              </>
            ) : (
              <form onSubmit={e => { e.preventDefault(); emailMutation.mutate(); }}>
                {authMode === 'register' && (
                  <input id="register-name" className="input" placeholder="Display name" value={guestName}
                    onChange={e => setGuestName(e.target.value)} style={{ marginBottom: 10 }} />
                )}
                <input id="auth-email" className="input" type="email" placeholder="Email" autoComplete="email"
                  value={email} onChange={e => setEmail(e.target.value)} style={{ marginBottom: 10 }} />
                <input id="auth-password" className="input" type="password"
                  placeholder={authMode === 'register' ? 'Password (8+ characters)' : 'Password'}
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                  value={password} onChange={e => setPassword(e.target.value)} style={{ marginBottom: 12 }} />
                <button id="btn-email-auth" className="btn-primary" style={{ width: '100%' }}
                  disabled={emailMutation.isPending || !email || !password}>
                  {emailMutation.isPending ? 'Please wait…' : authMode === 'register' ? 'Create account' : 'Log in'}
                </button>
              </form>
            )}

          </div>
        ) : (
          <div className="glass" style={{ padding: '14px 20px', marginBottom: 24, display: 'flex', alignItems: 'center', gap: 12 }}>
            <img src={user.avatarUrl} alt={user.displayName} style={{ width: 38, height: 38, borderRadius: '50%', border: '2px solid var(--accent)' }} onError={e => e.target.style.display='none'} />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{user.displayName}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>Ready to collab 🎧</div>
            </div>
          </div>
        )}

        <section className="glass" aria-label="Music accounts and playlist transfer" style={{ padding: 20, marginBottom: 24 }}>
          <h2 style={{ margin: '0 0 6px', fontSize: '1rem', fontWeight: 700 }}>Connect your music accounts</h2>
          <p style={{ margin: '0 0 16px', color: 'var(--text-muted)', fontSize: '0.82rem', lineHeight: 1.5 }}>
            Sign in to MusicCollab, then link Spotify and YouTube Music to move playlists between them. Guest accounts cannot link music services.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            {[
              { id: 'spotify', label: 'Spotify', icon: '🎵', color: '#1db954' },
              { id: 'youtube', label: 'YouTube Music', icon: '▶️', color: '#ff4b4b' },
            ].map((platform) => {
              const connected = Boolean(connectedPlatforms[platform.id]);
              return (
                <button
                  key={platform.id}
                  id={`landing-connect-${platform.id}`}
                  className="btn-ghost"
                  onClick={() => navigate(`/connect/${platform.id}`)}
                  disabled={!canLinkMusicAccounts || !integrations[platform.id]}
                  title={!canLinkMusicAccounts ? 'Sign in with a registered MusicCollab account; guest accounts cannot link services' : !integrations[platform.id] ? 'This provider is not configured by the server yet' : undefined}
                  style={{ minWidth: 0, minHeight: 76, padding: '12px 8px', display: 'flex', flexDirection: 'column', gap: 5, borderColor: connected ? `${platform.color}88` : 'var(--border)', opacity: canLinkMusicAccounts && integrations[platform.id] ? 1 : 0.55 }}
                >
                  <span style={{ color: platform.color, fontSize: '0.86rem' }}>{platform.icon} {connected ? 'Connected' : 'Connect'} {platform.label}</span>
                  {connected && <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem', fontWeight: 400 }}>Manage linked account</span>}
                  {!integrations[platform.id] && <span style={{ color: 'var(--text-faint)', fontSize: '0.66rem', fontWeight: 400 }}>Not configured</span>}
                </button>
              );
            })}
          </div>
          <button
            id="landing-open-transfer"
            className="btn-primary"
            onClick={() => navigate('/transfer')}
            disabled={!canLinkMusicAccounts}
            style={{ width: '100%', marginTop: 14 }}
          >
            🔀 Transfer a playlist
          </button>
          <div style={{ color: 'var(--text-faint)', fontSize: '0.72rem', textAlign: 'center', marginTop: 8 }}>
            {!isLoggedIn
              ? 'Log in or create a MusicCollab account before linking services.'
              : user?.isGuest
                ? 'Music account linking and playlist transfers are disabled for guest accounts.'
              : connectedPlatforms.spotify && connectedPlatforms.youtube
                ? 'Both accounts are connected. Choose a playlist and destination.'
                : 'Connect both accounts to transfer playlists between services.'}
          </div>
        </section>

        {/* Tab: Join / Create */}
        {isLoggedIn && (
          <>
            <div style={{ display: 'flex', gap: 8, marginBottom: 20, background: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: 4 }}>
              {['join','create'].map(t => (
                <button key={t} onClick={() => setTab(t)} style={{
                  flex: 1, padding: '10px', borderRadius: 9, border: 'none', cursor: 'pointer',
                  fontWeight: 600, fontSize: '0.875rem', fontFamily: 'inherit', transition: 'all 0.2s',
                  background: tab === t ? 'var(--accent)' : 'transparent',
                  color: tab === t ? '#000' : 'var(--text-muted)',
                }}>
                  {t === 'join' ? '🔗 Join Room' : '➕ Create Room'}
                </button>
              ))}
            </div>

            {tab === 'join' && (
              <div className="glass fade-in-up" style={{ padding: 24 }}>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 10, color: 'var(--text-muted)', fontSize: '0.85rem' }}>ROOM CODE</label>
                <input
                  id="join-code-input"
                  className="input"
                  placeholder="e.g. AB12CD"
                  value={joinCode}
                  onChange={e => setJoinCode(e.target.value.toUpperCase())}
                  onKeyDown={e => e.key === 'Enter' && joinMutation.mutate()}
                  maxLength={6}
                  style={{ marginBottom: 14, textTransform: 'uppercase', letterSpacing: '0.15em', fontWeight: 700, fontSize: '1.1rem', textAlign: 'center' }}
                />
                <button
                  id="btn-join-room"
                  className="btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => joinMutation.mutate()}
                  disabled={joinCode.length < 4 || joinMutation.isPending}
                >
                  {joinMutation.isPending ? <><span className="spin">⟳</span> Joining…</> : '🚀 Join Room'}
                </button>
              </div>
            )}

            {tab === 'create' && (
              <div className="glass fade-in-up" style={{ padding: 24 }}>
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text-muted)', fontSize: '0.85rem' }}>ROOM NAME</label>
                <input
                  id="room-name-input"
                  className="input"
                  placeholder="Friday Night Jams"
                  value={roomName}
                  onChange={e => setRoomName(e.target.value)}
                  style={{ marginBottom: 18 }}
                />
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text-muted)', fontSize: '0.85rem' }}>PASSWORD <span style={{ fontWeight: 400, color: 'var(--text-faint)' }}>(optional)</span></label>
                <input
                  id="room-password-create"
                  className="input"
                  type="password"
                  placeholder="Leave empty for an open room"
                  value={roomPassword}
                  onChange={e => setRoomPassword(e.target.value)}
                  autoComplete="new-password"
                  style={{ marginBottom: 18 }}
                />
                <label style={{ display: 'block', fontWeight: 600, marginBottom: 10, color: 'var(--text-muted)', fontSize: '0.85rem' }}>VIBE</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 18 }}>
                  {VIBES.map(v => (
                    <button key={v.value} id={`vibe-${v.value}`} onClick={() => setVibe(v.value)} style={{
                      padding: '10px 12px', borderRadius: 10, border: `1.5px solid ${vibe === v.value ? 'var(--accent)' : 'var(--border)'}`,
                      background: vibe === v.value ? 'var(--accent-dim)' : 'transparent',
                      cursor: 'pointer', textAlign: 'left', color: 'var(--text-primary)', fontFamily: 'inherit', transition: 'all 0.15s',
                    }}>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{v.label}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{v.desc}</div>
                    </button>
                  ))}
                </div>
                <button
                  id="btn-create-room"
                  className="btn-primary"
                  style={{ width: '100%' }}
                  onClick={() => createMutation.mutate()}
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending ? <><span className="spin">⟳</span> Creating…</> : '🎵 Create Room'}
                </button>
              </div>
            )}
          </>
        )}

        <p style={{ textAlign: 'center', marginTop: 28, color: 'var(--text-faint)', fontSize: '0.75rem' }}>
          Guests welcome · Works in real-time · 100% free
        </p>
      </div>
    </div>
  );
}
