import { useQuery } from '@tanstack/react-query';
import { getAnalytics } from '../api/rooms';

function Stat({ label, value }) {
  return (
    <div style={{ background: 'rgba(255,255,255,0.04)', borderRadius: 12, padding: '10px 12px' }}>
      <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>{value}</div>
      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{label}</div>
    </div>
  );
}

/** Session stats: top song, top contributor, genre breakdown. Refreshes every 15s while open. */
export default function RoomAnalytics({ roomId }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics', roomId],
    queryFn: () => getAnalytics(roomId),
    refetchInterval: 15_000,
  });

  if (isLoading) return <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}><span className="spin">⟳</span> Loading stats…</div>;
  if (error) return <div style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>Couldn't load stats.</div>;

  const maxGenre = Math.max(1, ...data.genres.map((g) => g.count));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        <Stat label="songs" value={data.totalSongs} />
        <Stat label="votes" value={data.totalVotes} />
        <Stat label="played" value={data.played} />
      </div>

      {data.mostVotedSong && (
        <div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: 6 }}>🏆 MOST VOTED</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img src={data.mostVotedSong.albumArt} alt="" style={{ width: 40, height: 40, borderRadius: 8, objectFit: 'cover', background: '#1a1a2e' }} onError={e => { e.target.style.visibility = 'hidden'; }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 600, fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{data.mostVotedSong.title}</div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{data.mostVotedSong.voteCount > 0 ? '+' : ''}{data.mostVotedSong.voteCount} votes</div>
            </div>
          </div>
        </div>
      )}

      {data.contributors.length > 0 && (
        <div>
          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: 6 }}>🙌 TOP CONTRIBUTORS</div>
          {data.contributors.slice(0, 5).map((c, i) => (
            <div key={c.userId} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', marginBottom: 4 }}>
              <span style={{ width: 18, color: 'var(--text-faint)' }}>{i + 1}.</span>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.displayName}</span>
              <span style={{ color: 'var(--text-muted)' }}>{c.songsAdded} added · {c.votesCast} votes</span>
            </div>
          ))}
        </div>
      )}

      <div>
        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: 6 }}>🎼 GENRES</div>
        {data.genres.length === 0 ? (
          <div style={{ fontSize: '0.78rem', color: 'var(--text-faint)' }}>
            Genre data needs real Spotify songs (not available in demo mode).
          </div>
        ) : data.genres.map((g) => (
          <div key={g.genre} style={{ marginBottom: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: 2 }}>
              <span style={{ textTransform: 'capitalize' }}>{g.genre}</span>
              <span style={{ color: 'var(--text-muted)' }}>{g.count}</span>
            </div>
            <div style={{ height: 5, background: 'var(--border)', borderRadius: 9 }}>
              <div style={{ height: '100%', width: `${(g.count / maxGenre) * 100}%`, background: 'var(--accent)', borderRadius: 9 }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
