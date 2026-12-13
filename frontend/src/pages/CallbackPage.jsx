import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { takeReturnTo } from '../utils/returnTo';

// The backend redirects here as /callback#token=…&platform=… (fragment, so the
// token never reaches server logs). Older links using ?token= still work.
function readParams() {
  const hash = new URLSearchParams(window.location.hash.slice(1));
  const query = new URLSearchParams(window.location.search);
  const get = (k) => hash.get(k) || query.get(k);
  return { token: get('token'), platform: get('platform'), error: get('error'), returnTo: get('returnTo') };
}

export default function CallbackPage() {
  const navigate  = useNavigate();
  const { login } = useAuth();
  // Read once: the effect below clears the URL
  const [params] = useState(readParams);
  const { platform } = params;

  useEffect(() => {
    const { token, error } = params;
    // Remove the token from the address bar / history right away
    window.history.replaceState(null, '', '/callback');

    if (error) {
      const returnTo = params.returnTo || '/profile';
      navigate(`${returnTo}${returnTo.includes('?') ? '&' : '?'}error=${encodeURIComponent(error)}`, { replace: true });
      return;
    }
    if (!token) { navigate('/', { replace: true }); return; }

    localStorage.setItem('mc_token', token);
    api.get('/auth/me')
      .then(r => {
        login(token, r.data);
        const savedReturnTo = takeReturnTo();
        navigate(params.returnTo || savedReturnTo || (platform ? '/profile' : '/'), { replace: true });
      })
      .catch(() => navigate('/', { replace: true }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 16 }}>
      <span style={{ fontSize: 36 }} className="spin">⟳</span>
      <div style={{ color: 'var(--text-muted)' }}>
        {platform ? `Connecting ${platform}…` : 'Signing you in…'}
      </div>
    </div>
  );
}
