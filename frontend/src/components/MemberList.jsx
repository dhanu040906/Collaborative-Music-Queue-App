export default function MemberList({ members, ownerId, currentUserId, isOwner, onKick }) {
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent)', animation: 'pulse-ring 2s infinite' }} />
        <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          {members.length} {members.length === 1 ? 'member' : 'members'} online
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {members.map((m, i) => {
          const memberIsOwner = String(m.userId) === String(ownerId);
          const isMe = String(m.userId) === String(currentUserId);
          return (
            <div key={m.userId || i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ position: 'relative', flexShrink: 0 }}>
                <img
                  src={m.avatarUrl}
                  alt={m.displayName}
                  style={{ width: 36, height: 36, borderRadius: '50%', background: '#1a1a2e', objectFit: 'cover', border: '2px solid var(--accent)' }}
                  onError={e => { e.target.style.visibility = 'hidden'; }}
                />
                <div style={{ position: 'absolute', bottom: 0, right: 0, width: 10, height: 10, background: 'var(--accent)', borderRadius: '50%', border: '2px solid var(--bg-base)' }} />
              </div>
              <span style={{ flex: 1, minWidth: 0, fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {m.displayName}
                {memberIsOwner && <span title="Room owner" style={{ marginLeft: 6 }}>👑</span>}
                {isMe && <span style={{ marginLeft: 6, color: 'var(--text-faint)', fontSize: '0.75rem' }}>(you)</span>}
              </span>
              {isOwner && !isMe && (
                <button
                  id={`kick-${m.userId}`}
                  onClick={() => onKick(m)}
                  title={`Remove ${m.displayName} from the room`}
                  className="btn-ghost"
                  style={{ padding: '3px 10px', fontSize: '0.7rem', color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.3)' }}
                >Kick</button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
