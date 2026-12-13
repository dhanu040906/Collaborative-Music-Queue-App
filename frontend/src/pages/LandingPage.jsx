import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { getRoomByCode } from '../api/rooms';
import { guestLogin, login as emailLogin, register } from '../api/auth';
import { errorMessage } from '../utils/formatDuration';
import { takeReturnTo } from '../utils/returnTo';

export default function LandingPage() {
  const navigate = useNavigate();
  const { login, isLoggedIn, user } = useAuth();
  const [guestName, setGuestName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [authMode, setAuthMode] = useState('guest');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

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

  const onSignedIn = ({ token, user: signedInUser }) => {
    login(token, signedInUser);
    toast.success(`Welcome, ${signedInUser.displayName}! 👋`);
    const returnTo = takeReturnTo();
    if (returnTo) navigate(returnTo);
  };

  const guestMutation = useMutation({
    mutationFn: () => guestLogin(guestName.trim()),
    onSuccess: onSignedIn,
    onError: (err) => toast.error(errorMessage(err, 'Could not sign in. Try again.')),
  });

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

  const joinMutation = useMutation({
    mutationFn: () => getRoomByCode(joinCode.trim().toUpperCase()),
    onSuccess: (room) => navigate(`/room/${room.joinCode}`),
    onError: () => toast.error('Room not found. Check the code!'),
  });

  return (
    <div style={{ minHeight: '100vh', position: 'relative', overflow: 'hidden' }}>
      <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none' }}>
        <div style={{ position: 'absolute', top: '-10%', left: '20%', width: 600, height: 600, borderRadius: '50%', background: 'radial-gradient(circle, rgba(29,185,84,0.12) 0%, transparent 70%)' }} />
        <div style={{ position: 'absolute', bottom: '-5%', right: '15%', width: 500, height: 500, borderRadius: '50%', background: 'radial-gradient(circle, rgba(124,58,237,0.12) 0%, transparent 70%)' }} />
      </div>
      <div style={{ position: 'relative', zIndex: 1 }}>
        {isLoggedIn && <Navbar />}
        <main style={{ width: '100%', maxWidth: 520, margin: '0 auto', padding: '48px 20px' }} className="fade-in-up">
          <header style={{ textAlign: 'center', marginBottom: 32 }}>
            <div aria-hidden="true" style={{ fontSize: 56, marginBottom: 12 }}>🎵</div>
            <h1 style={{ fontSize: '2.5rem', fontWeight: 800, margin: 0, lineHeight: 1.1 }}><span className="gradient-text">MusicCollab</span></h1>
            <p style={{ color: 'var(--text-muted)', marginTop: 10, fontSize: '1rem' }}>The democratic DJ booth. Add songs, vote, vibe together.</p>
          </header>

          {!isLoggedIn ? (
            <section className="glass" style={{ padding: 26 }}>
              <h2 style={{ margin: '0 0 14px', fontSize: '1rem', fontWeight: 600, color: 'var(--text-muted)' }}>👤 Sign in to MusicCollab</h2>
              <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
                {[['guest', 'Guest'], ['login', 'Log in'], ['register', 'Sign up']].map(([mode, label]) => (
                  <button key={mode} id={`auth-mode-${mode}`} type="button" onClick={() => setAuthMode(mode)} className="btn-ghost" style={{
                    flex: 1, padding: '7px 10px', fontSize: '0.8rem', borderColor: authMode === mode ? 'var(--accent)' : 'var(--border)', color: authMode === mode ? 'var(--accent)' : 'var(--text-muted)',
                  }}>{label}</button>
                ))}
              </div>
              {authMode === 'guest' ? (
                <form onSubmit={(event) => { event.preventDefault(); guestMutation.mutate(); }}>
                  <input id="guest-name" className="input" placeholder="Your display name (optional)" value={guestName} onChange={(event) => setGuestName(event.target.value)} style={{ marginBottom: 12 }} />
                  <button id="btn-guest-login" className="btn-primary" style={{ width: '100%' }} disabled={guestMutation.isPending}>
                    {guestMutation.isPending ? 'Signing in…' : '✨ Continue as Guest'}
                  </button>
                </form>
              ) : (
                <form onSubmit={(event) => { event.preventDefault(); emailMutation.mutate(); }}>
                  {authMode === 'register' && <input id="register-name" className="input" placeholder="Display name" value={guestName} onChange={(event) => setGuestName(event.target.value)} style={{ marginBottom: 10 }} />}
                  <input id="auth-email" className="input" type="email" placeholder="Email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} style={{ marginBottom: 10 }} />
                  <input id="auth-password" className="input" type="password" placeholder={authMode === 'register' ? 'Password (8+ characters)' : 'Password'} autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)} style={{ marginBottom: 12 }} />
                  <button id="btn-email-auth" className="btn-primary" style={{ width: '100%' }} disabled={emailMutation.isPending || !email || !password}>
                    {emailMutation.isPending ? 'Please wait…' : authMode === 'register' ? 'Create account' : 'Log in'}
                  </button>
                </form>
              )}
              <p style={{ color: 'var(--text-faint)', fontSize: '0.75rem', textAlign: 'center', margin: '14px 0 0' }}>This signs you into MusicCollab. Spotify and Google accounts are linked separately.</p>
            </section>
          ) : (
            <>
              <section className="glass" style={{ padding: 18, marginBottom: 18, display: 'flex', alignItems: 'center', gap: 12 }}>
                <img src={user.avatarUrl} alt="" style={{ width: 40, height: 40, borderRadius: '50%', border: '2px solid var(--accent)' }} onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                <div><div style={{ fontWeight: 600 }}>{user.displayName}</div><div style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>Ready to listen together</div></div>
              </section>

              <section className="glass" style={{ padding: 24, marginBottom: 16 }} aria-label="Join a listening room">
                <h2 style={{ margin: '0 0 14px', fontSize: '1rem' }}>🔗 Join a room</h2>
                <form onSubmit={(event) => { event.preventDefault(); joinMutation.mutate(); }}>
                  <label htmlFor="join-code-input" style={{ display: 'block', marginBottom: 8, color: 'var(--text-muted)', fontSize: '0.82rem' }}>Enter the room code from your host</label>
                  <input id="join-code-input" className="input" placeholder="e.g. AB12CD" value={joinCode} onChange={(event) => setJoinCode(event.target.value.toUpperCase())} maxLength={6} style={{ marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.15em', fontWeight: 700, textAlign: 'center' }} />
                  <button id="btn-join-room" className="btn-primary" style={{ width: '100%' }} disabled={joinCode.length < 4 || joinMutation.isPending}>
                    {joinMutation.isPending ? 'Joining…' : '🚀 Join Room'}
                  </button>
                </form>
              </section>

              <section className="glass" style={{ padding: 22, textAlign: 'center' }} aria-label="Create a listening room">
                <h2 style={{ margin: '0 0 8px', fontSize: '1rem' }}>Hosting a session?</h2>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', margin: '0 0 14px' }}>Create a room on its own page, then share the invite code with friends.</p>
                <button id="landing-create-room" className="btn-primary" style={{ width: '100%' }} onClick={() => navigate('/create-room')}>➕ Create a room</button>
              </section>
            </>
          )}
          <p style={{ textAlign: 'center', marginTop: 24, color: 'var(--text-faint)', fontSize: '0.75rem' }}>Guests welcome · Live collaborative queues</p>
        </main>
      </div>
    </div>
  );
}
