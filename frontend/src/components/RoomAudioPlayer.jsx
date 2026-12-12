import { useCallback, useEffect, useRef, useState } from 'react';
import { formatDuration } from '../utils/formatDuration';

function roomPositionMs(playback) {
  const base = Number(playback?.positionMs) || 0;
  if (!playback?.isPlaying || !playback.startedAt) return base;
  const startedAt = new Date(playback.startedAt).getTime();
  return base + (Number.isFinite(startedAt) ? Math.max(0, Date.now() - startedAt) : 0);
}

export default function RoomAudioPlayer({ song, playback, isOwner, onControl, onEnded, onNext, hasNext, busy }) {
  const audioRef = useRef(null);
  const playbackRef = useRef(playback);
  const enabledRef = useRef(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(song.durationMs || 0);
  const [error, setError] = useState('');

  playbackRef.current = playback;

  const tryPlay = useCallback((audio) => {
    const result = audio.play();
    if (result?.catch) {
      result.catch(() => setError('Playback was blocked. Press Enable sound to try again.'));
    }
  }, []);

  const syncToRoom = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !song.audioUrl) return null;
    const state = playbackRef.current || {};

    if (audio.readyState >= 1) {
      const target = Math.max(0, roomPositionMs(state));
      const bounded = Number.isFinite(audio.duration) ? Math.min(target, audio.duration * 1000) : target;
      if (Math.abs(audio.currentTime * 1000 - bounded) > 1200) audio.currentTime = bounded / 1000;
    }

    if (!state.isPlaying || !enabledRef.current) {
      audio.pause();
      return null;
    }

    const startTime = state.startedAt ? new Date(state.startedAt).getTime() : NaN;
    const delayMs = Number.isFinite(startTime) ? startTime - Date.now() : 0;
    if (delayMs > 80) {
      return window.setTimeout(() => tryPlay(audio), delayMs);
    }
    tryPlay(audio);
    return null;
  }, [song.audioUrl, tryPlay]);

  useEffect(() => {
    setPositionMs(0);
    setDurationMs(song.durationMs || 0);
    setError('');
    if (audioRef.current) audioRef.current.load();
  }, [song.id, song.audioUrl, song.durationMs]);

  useEffect(() => {
    const timer = syncToRoom();
    return () => { if (timer) window.clearTimeout(timer); };
  }, [syncToRoom, playback?.isPlaying, playback?.positionMs, playback?.startedAt, soundEnabled, song.id]);

  const enableSound = () => {
    enabledRef.current = true;
    setSoundEnabled(true);
    setError('');
    const audio = audioRef.current;
    if (audio && (playbackRef.current?.isPlaying || isOwner)) tryPlay(audio);
    if (isOwner && !playbackRef.current?.isPlaying) {
      onControl('play', Math.round((audio?.currentTime || 0) * 1000));
    }
  };

  const togglePlayback = () => {
    if (!isOwner) return;
    const audio = audioRef.current;
    const at = Math.round((audio?.currentTime || 0) * 1000);
    if (playbackRef.current?.isPlaying) {
      onControl('pause', at);
    } else {
      setError('');
      tryPlay(audio);
      onControl('play', at);
    }
  };

  const seek = (value) => {
    const next = Number(value);
    setPositionMs(next);
    if (audioRef.current) audioRef.current.currentTime = next / 1000;
  };

  const commitSeek = () => {
    if (isOwner) onControl('seek', positionMs);
  };

  const onMetadata = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (Number.isFinite(audio.duration)) setDurationMs(Math.round(audio.duration * 1000));
    syncToRoom();
  };

  return (
    <div style={{ marginTop: 14, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,0.04)', textAlign: 'left' }}>
      <audio
        ref={audioRef}
        src={song.audioUrl}
        preload="metadata"
        onLoadedMetadata={onMetadata}
        onTimeUpdate={() => setPositionMs(Math.round((audioRef.current?.currentTime || 0) * 1000))}
        onDurationChange={onMetadata}
        onEnded={() => { if (isOwner) onEnded(); }}
      />
      <div style={{ display: 'flex', gap: 8, minWidth: 0 }}>
        {isOwner && soundEnabled ? (
          <button className="btn-primary" onClick={togglePlayback} style={{ flex: 1, minWidth: 0, padding: '10px 8px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
            {playback?.isPlaying ? '⏸ Pause' : '▶ Play'}
          </button>
        ) : (
          <button className="btn-primary" onClick={enableSound} style={{ flex: 1, minWidth: 0, padding: '10px 8px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
            {soundEnabled ? '🔊 Sound on' : '🔊 Enable sound'}
          </button>
        )}
        <button className="btn-ghost" onClick={onNext} disabled={busy || !hasNext} style={{ flex: 1, minWidth: 0, padding: '10px 8px', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
          ⏭ {hasNext ? 'Next song' : 'Queue finished'}
        </button>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 12 }}>
        <input
          aria-label="Seek through current song"
          type="range"
          min="0"
          max={durationMs || 0}
          step="250"
          value={Math.min(positionMs, durationMs || positionMs)}
          disabled={!isOwner || !durationMs}
          onChange={(event) => seek(event.target.value)}
          onPointerUp={commitSeek}
          onKeyUp={commitSeek}
          style={{ flex: 1, accentColor: 'var(--accent)', minWidth: 40 }}
        />
        <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
          {formatDuration(positionMs)} / {durationMs ? formatDuration(durationMs) : '--:--'}
        </span>
      </div>
      <div style={{ color: 'var(--text-faint)', fontSize: '0.7rem', marginTop: 8 }}>
        {isOwner
          ? 'Host controls playback for everyone. Each listener enables sound once.'
          : soundEnabled ? 'Playback is synced to the room host.' : 'Enable sound in this browser to hear the room.'}
      </div>
      {error && <div role="status" style={{ color: 'var(--danger)', fontSize: '0.75rem', marginTop: 6 }}>{error}</div>}
    </div>
  );
}
