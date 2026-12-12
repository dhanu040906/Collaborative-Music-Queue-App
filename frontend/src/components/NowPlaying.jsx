import { formatDuration } from '../utils/formatDuration';
import RoomAudioPlayer from './RoomAudioPlayer';

export default function NowPlaying({ song, upNext, isOwner, onNext, busy, playback, onPlaybackControl, onEnded }) {
  if (!song) {
    return (
      <div style={{ textAlign: 'center', padding: '12px 0', color: 'var(--text-faint)', fontSize: '0.85rem' }}>
        <div style={{ fontSize: 28, marginBottom: 6 }}>⏸️</div>
        Nothing playing yet.
        {upNext && (
          <div style={{ marginTop: 6 }}>Up next: <strong style={{ color: 'var(--text-muted)' }}>{upNext.title}</strong></div>
        )}
        {upNext && (
          <button id="btn-start-playing" className="btn-primary" onClick={onNext} disabled={busy} style={{ marginTop: 14, width: '100%' }}>
            ▶ Start with the top song
          </button>
        )}
        {!upNext && <div style={{ marginTop: 4 }}>Add songs and upvote your favourites!</div>}
      </div>
    );
  }

  return (
    <div style={{ textAlign: 'center' }}>
      <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', color: 'var(--accent)', marginBottom: 12, textTransform: 'uppercase' }}>
        🎶 Now Playing
      </div>
      <div style={{ position: 'relative', display: 'inline-grid', placeItems: 'center', width: 110, height: 110, marginBottom: 14, borderRadius: 16, background: '#1a1a2e', boxShadow: '0 8px 32px rgba(29,185,84,0.3)', fontSize: 42 }}>
        {song.albumArt ? <img
          src={song.albumArt}
          alt={song.title}
          style={{ width: 110, height: 110, borderRadius: 16, objectFit: 'cover' }}
          onError={e => { e.target.style.visibility = 'hidden'; }}
        /> : '🎵'}
        <div style={{ position: 'absolute', inset: 0, borderRadius: 16, border: '2px solid var(--accent)', animation: 'pulse-ring 2.5s infinite' }} />
      </div>
      <div style={{ fontWeight: 700, fontSize: '1rem', marginBottom: 2, padding: '0 8px' }}>{song.title}</div>
      <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem', marginBottom: 4 }}>{song.artist}</div>
      <div style={{ color: 'var(--text-faint)', fontSize: '0.75rem' }}>
        {song.durationMs ? `${formatDuration(song.durationMs)} · ` : ''}added by {song.addedBy?.displayName || 'someone'}
      </div>
      {song.source === 'local' && song.audioUrl ? (
        <RoomAudioPlayer
          song={song}
          playback={playback}
          isOwner={isOwner}
          onControl={onPlaybackControl}
          onEnded={onEnded}
          onNext={onNext}
          hasNext={!!upNext}
          busy={busy}
        />
      ) : (
        <div style={{ marginTop: 12, color: 'var(--text-faint)', fontSize: '0.75rem' }}>
          This queue item has no local audio file to play here.
        </div>
      )}
      {upNext && (
        <div style={{ marginTop: 12, fontSize: '0.78rem', color: 'var(--text-muted)' }}>
          Up next: <strong>{upNext.title}</strong>
        </div>
      )}
      {isOwner && !(song.source === 'local' && song.audioUrl) && (
        <button id="btn-next-song" className="btn-primary" onClick={onNext} disabled={busy} style={{ marginTop: 14, width: '100%' }}>
          ⏭ {upNext ? 'Next song' : 'Finish song'}
        </button>
      )}
    </div>
  );
}
