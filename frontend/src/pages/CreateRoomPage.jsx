import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import Navbar from '../components/Navbar';
import { useAuth } from '../context/AuthContext';
import { createRoom } from '../api/rooms';
import { errorMessage } from '../utils/formatDuration';

const VIBES = [
  { value: 'chill', label: '🌊 Chill', desc: 'Laid-back vibes' },
  { value: 'hype', label: '🔥 Hype', desc: 'High energy' },
  { value: 'study', label: '📚 Study', desc: 'Focus mode' },
  { value: 'party', label: '🎉 Party', desc: "Let's go!" },
  { value: 'road-trip', label: '🚗 Road Trip', desc: 'Miles of music' },
];

export default function CreateRoomPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [roomName, setRoomName] = useState('');
  const [roomPassword, setRoomPassword] = useState('');
  const [vibe, setVibe] = useState('chill');

  const createMutation = useMutation({
    mutationFn: () => createRoom({
      name: roomName.trim() || 'My Collab Room',
      vibe,
      password: roomPassword || undefined,
    }),
    onSuccess: (room) => {
      toast.success(`Room "${room.name}" created!`);
      navigate(`/room/${room.joinCode}`);
    },
    onError: (err) => {
      const details = err.response?.data?.details;
      toast.error(details ? Object.values(details).flat()[0] : errorMessage(err, 'Failed to create room'));
    },
  });

  return (
    <div style={{ minHeight: '100vh' }}>
      <Navbar />
      <main style={{ maxWidth: 560, margin: '48px auto', padding: '0 20px' }} className="fade-in-up">
        <header style={{ textAlign: 'center', marginBottom: 28 }}>
          <div aria-hidden="true" style={{ fontSize: 42, marginBottom: 8 }}>🎧</div>
          <h1 className="gradient-text" style={{ margin: 0, fontSize: '1.8rem', fontWeight: 800 }}>Create a listening room</h1>
          <p style={{ color: 'var(--text-muted)', lineHeight: 1.5 }}>Set the vibe, invite friends, and build a queue together.</p>
        </header>

        {!user ? (
          <section className="glass" style={{ padding: 24, textAlign: 'center' }}>
            <h2 style={{ marginTop: 0 }}>Sign in to create a room</h2>
            <p style={{ color: 'var(--text-muted)' }}>You can sign in or continue as a guest from the home page.</p>
            <button className="btn-primary" onClick={() => navigate('/')}>Go to sign in</button>
          </section>
        ) : (
          <form className="glass" style={{ padding: 26 }} onSubmit={(event) => { event.preventDefault(); createMutation.mutate(); }}>
            <label htmlFor="room-name-input" style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text-muted)', fontSize: '0.85rem' }}>ROOM NAME</label>
            <input
              id="room-name-input"
              className="input"
              placeholder="Friday Night Jams"
              value={roomName}
              onChange={(event) => setRoomName(event.target.value)}
              maxLength={60}
              style={{ marginBottom: 18 }}
            />

            <label htmlFor="room-password-create" style={{ display: 'block', fontWeight: 600, marginBottom: 8, color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              ROOM PASSWORD <span style={{ fontWeight: 400, color: 'var(--text-faint)' }}>(optional)</span>
            </label>
            <input
              id="room-password-create"
              className="input"
              type="password"
              placeholder="Leave empty for an open room"
              value={roomPassword}
              onChange={(event) => setRoomPassword(event.target.value)}
              autoComplete="new-password"
              style={{ marginBottom: 20 }}
            />

            <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontWeight: 600, marginBottom: 10, color: 'var(--text-muted)', fontSize: '0.85rem' }}>CHOOSE A VIBE</legend>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, marginBottom: 20 }}>
                {VIBES.map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    id={`vibe-${option.value}`}
                    aria-pressed={vibe === option.value}
                    onClick={() => setVibe(option.value)}
                    style={{
                      padding: '10px 12px', borderRadius: 10,
                      border: `1.5px solid ${vibe === option.value ? 'var(--accent)' : 'var(--border)'}`,
                      background: vibe === option.value ? 'var(--accent-dim)' : 'transparent',
                      cursor: 'pointer', textAlign: 'left', color: 'var(--text-primary)', fontFamily: 'inherit',
                    }}
                  >
                    <span style={{ display: 'block', fontWeight: 600, fontSize: '0.85rem' }}>{option.label}</span>
                    <span style={{ display: 'block', fontSize: '0.72rem', color: 'var(--text-muted)' }}>{option.desc}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <button id="btn-create-room" type="submit" className="btn-primary" style={{ width: '100%' }} disabled={createMutation.isPending}>
              {createMutation.isPending ? <><span className="spin">⟳</span> Creating…</> : '🎵 Create Room'}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
