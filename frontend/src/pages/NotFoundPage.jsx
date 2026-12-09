import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 14, padding: 24, textAlign: 'center' }}>
      <div style={{ fontSize: 52 }}>🎧</div>
      <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800 }}>This page skipped a beat</h1>
      <p style={{ margin: 0, color: 'var(--text-muted)' }}>We couldn't find the page you were looking for.</p>
      <Link to="/" className="btn-primary" style={{ textDecoration: 'none', marginTop: 8 }}>← Back to Home</Link>
    </div>
  );
}
