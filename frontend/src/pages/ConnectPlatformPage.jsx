import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { getIntegrationStatus } from '../api/spotify';
import { connectPlatform } from '../api/transfer';

const PROVIDERS = {
  spotify: { label: 'Spotify', icon: '🎵', color: '#1db954', description: 'Read your playlists and create transferred playlists in Spotify.' },
  youtube: { label: 'YouTube Music', icon: '▶️', color: '#ff4b4b', description: 'Read your playlists and create transferred playlists in YouTube Music.' },
};

const OAUTH_ERRORS = {
  guest_account: 'Guest accounts cannot link music services. Log in with a registered MusicCollab account.',
  login_required: 'Log in with a registered MusicCollab account before linking a service.',
  spotify_denied: 'Spotify authorization was cancelled.',
  youtube_denied: 'YouTube authorization was cancelled.',
  spotify_not_configured: 'Spotify OAuth is not configured on the server yet.',
  youtube_not_configured: 'Google OAuth is not configured on the server yet.',
  invalid_state: 'The authorization session expired. Please try again.',
};

export default function ConnectPlatformPage() {
  const { platform } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, token } = useAuth();
  const [available, setAvailable] = useState(null);
  const provider = PROVIDERS[platform];
  const connected = Boolean(user?.connectedPlatforms?.[platform]);
  const canLink = Boolean(user && !user.isGuest && token);

  useEffect(() => {
    getIntegrationStatus()
      .then((status) => setAvailable(Boolean(status[platform])))
      .catch(() => setAvailable(false));
  }, [platform]);

  useEffect(() => {
    const error = searchParams.get('error');
    if (!error) return;
    toast.error(OAUTH_ERRORS[error] || 'Could not link that music account.');
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  if (!provider) {
    return <div style={{ padding: 40, textAlign: 'center' }}>Unknown music service.</div>;
  }

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <main style={{ maxWidth: 540, margin: '48px auto', padding: '0 20px' }}>
        <section className="glass" style={{ padding: 28, textAlign: 'center' }}>
          <div aria-hidden="true" style={{ fontSize: 46, marginBottom: 12 }}>{provider.icon}</div>
          <h1 style={{ margin: '0 0 10px', fontSize: '1.55rem' }}>Connect your {provider.label} account</h1>
          <p style={{ color: 'var(--text-muted)', lineHeight: 1.6, margin: '0 0 16px' }}>{provider.description}</p>

          <div role="note" style={{
            borderRadius: 12, padding: 14, marginBottom: 18, textAlign: 'left',
            background: provider.color + '18', border: `1px solid ${provider.color}55`,
            color: 'var(--text-primary)', fontSize: '0.84rem', lineHeight: 1.55,
          }}>
            <strong>This can be a different account from your MusicCollab login.</strong>{' '}
            Select the Spotify account or Google account that owns the playlists you want to transfer.
          </div>

          <ol style={{
            textAlign: 'left', color: 'var(--text-muted)', lineHeight: 1.7,
            padding: '14px 18px 14px 38px', margin: '0 0 20px',
            borderRadius: 12, background: 'var(--bg-card)', fontSize: '0.84rem',
          }}>
            <li>Click the button below to open the official {platform === 'youtube' ? 'Google' : 'Spotify'} sign-in page.</li>
            <li>Enter your {platform === 'youtube' ? 'Google' : 'Spotify'} credentials there, or choose another signed-in account.</li>
            <li>Review and approve MusicCollab’s playlist access request.</li>
            <li>You’ll return here. Connect the other service too, then open Playlist transfer.</li>
          </ol>

          <p style={{ color: 'var(--text-faint)', fontSize: '0.76rem', lineHeight: 1.5, margin: '0 0 18px' }}>
            Your password is entered only on the official {platform === 'youtube' ? 'Google' : 'Spotify'} page, never in MusicCollab. If the provider opens the wrong account automatically, switch accounts there and try again.
          </p>

          {!user ? (
            <div role="status" style={{ color: 'var(--text-muted)', marginBottom: 18 }}>
              Log in or create a MusicCollab account to continue. You’ll choose the {provider.label} account separately on the next page.
            </div>
          ) : user.isGuest ? (
            <div role="status" style={{ borderRadius: 12, padding: 14, background: 'rgba(239,68,68,0.1)', color: '#fca5a5', marginBottom: 18 }}>
              Guest accounts cannot link Spotify or YouTube Music. Log out and sign in with a registered account to use playlist transfers.
            </div>
          ) : connected ? (
            <div role="status" style={{ borderRadius: 12, padding: 14, background: 'var(--accent-dim)', color: 'var(--accent)', marginBottom: 18 }}>
              ✓ {provider.label} is linked to {user.displayName}’s MusicCollab account.
            </div>
          ) : (
            <div role="status" style={{ color: 'var(--text-muted)', marginBottom: 18 }}>
              You’ll authorize {provider.label}, then return here. The connection will be saved to your MusicCollab account.
            </div>
          )}

          {canLink && (
            <button
              id={`authorize-${platform}`}
              className="btn-primary"
              disabled={available !== true}
              onClick={() => connectPlatform(platform, token, `/connect/${platform}`)}
              style={{ width: '100%', background: provider.color, opacity: available === true ? 1 : 0.55 }}
            >
              {available === null
                ? 'Checking connection setup…'
                : available
                  ? connected ? `Reconnect ${provider.label}` : `Continue to ${provider.label}`
                  : `${provider.label} is not configured`}
            </button>
          )}

          <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
            <button className="btn-ghost" onClick={() => navigate('/')} style={{ flex: 1 }}>Home</button>
            {canLink && (
              <button className="btn-ghost" onClick={() => navigate('/transfer')} style={{ flex: 1 }}>Playlist transfer</button>
            )}
          </div>
          {available === false && user && !user.isGuest && (
            <div role="status" style={{
              marginTop: 16, padding: 14, borderRadius: 12, textAlign: 'left',
              background: 'rgba(245,158,11,0.10)', border: '1px solid rgba(245,158,11,0.35)',
              color: 'var(--text-primary)', fontSize: '0.8rem', lineHeight: 1.55,
            }}>
              <strong>{provider.label} sign-in is unavailable because this app is not configured yet.</strong>
              <div style={{ marginTop: 6, color: 'var(--text-muted)' }}>
                The app owner must add the {platform === 'spotify'
                  ? <><code>SPOTIFY_CLIENT_ID</code> and <code>SPOTIFY_CLIENT_SECRET</code></>
                  : <><code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code></>} values to the backend environment and restart the server.
                These are developer credentials for the app, not your personal {platform === 'youtube' ? 'Google' : 'Spotify'} login.
              </div>
              <div style={{ marginTop: 6, color: 'var(--text-muted)' }}>
                After setup, this button will open the official {platform === 'youtube' ? 'Google' : 'Spotify'} sign-in page. That is where you enter your personal account credentials.
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
