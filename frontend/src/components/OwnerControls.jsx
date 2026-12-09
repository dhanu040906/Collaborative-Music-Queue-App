/** Owner-only actions: skip, clear queue, close the room. */
export default function OwnerControls({ onSkip, onClear, onDelete, hasNowPlaying, queueLength, busy }) {
  return (
    <div>
      <h3 style={{ margin: '0 0 12px', fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-muted)' }}>👑 Owner controls</h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button id="btn-skip" className="btn-ghost" onClick={onSkip} disabled={busy || !hasNowPlaying}>
          ⏩ Skip current song
        </button>
        <button
          id="btn-clear-queue"
          className="btn-ghost"
          disabled={busy || queueLength === 0}
          onClick={() => window.confirm(`Remove all ${queueLength} songs from the queue?`) && onClear()}
        >
          🧹 Clear queue
        </button>
        <button
          id="btn-delete-room"
          className="btn-ghost"
          disabled={busy}
          style={{ color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.3)' }}
          onClick={() => window.confirm('Close this room for everyone? This cannot be undone.') && onDelete()}
        >
          🚪 Close room
        </button>
      </div>
    </div>
  );
}
