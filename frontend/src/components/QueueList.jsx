import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import QueueItemCard from './QueueItem';

export default function QueueList({ queue, playedQueue = [], onVote, onRemove, isOwner }) {
  if (queue.length === 0 && playedQueue.length === 0) {
    return (
      <div style={{ textAlign: 'center', padding: '48px 16px', color: 'var(--text-muted)' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🎵</div>
        <div style={{ fontWeight: 600, marginBottom: 6 }}>Queue is empty</div>
        <div style={{ fontSize: '0.85rem' }}>Search for a song above to add it!</div>
      </div>
    );
  }

  // `layout` animates songs sliding to their new position when votes reorder the queue.
  // reducedMotion="user" turns movement off for people who ask their OS for less motion.
  return (
    <MotionConfig reducedMotion="user">
      <div>
        {queue.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--text-muted)' }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>No upcoming songs</div>
            <div style={{ fontSize: '0.85rem' }}>Played songs stay listed below. Add more songs any time.</div>
          </div>
        ) : (
          <>
            <div style={{ color: 'var(--text-faint)', fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>Up next</div>
            <AnimatePresence initial={false}>
              {queue.map((item, i) => (
                <motion.div
                  key={item.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: -24, transition: { duration: 0.18 } }}
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                >
                  <QueueItemCard
                    item={item}
                    rank={i + 1}
                    onVote={onVote}
                    onRemove={onRemove}
                    isOwner={isOwner}
                  />
                </motion.div>
              ))}
            </AnimatePresence>
          </>
        )}
        {playedQueue.length > 0 && (
          <section aria-label="Recently played songs" style={{ marginTop: queue.length ? 22 : 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: '0.82rem', fontWeight: 700, marginBottom: 8 }}>
              <span aria-hidden="true">✓</span> Played songs <span style={{ color: 'var(--text-faint)', fontWeight: 400 }}>({playedQueue.length})</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {playedQueue.map((item) => (
                <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0, padding: '8px 10px', borderRadius: 10, background: 'rgba(255,255,255,0.025)' }}>
                  {item.albumArt ? (
                    <img src={item.albumArt} alt="" style={{ width: 38, height: 38, borderRadius: 7, objectFit: 'cover', flexShrink: 0 }} />
                  ) : (
                    <div aria-hidden="true" style={{ width: 38, height: 38, borderRadius: 7, display: 'grid', placeItems: 'center', background: '#1a1a2e', flexShrink: 0 }}>🎵</div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.84rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</div>
                    <div style={{ color: 'var(--text-faint)', fontSize: '0.74rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.artist}</div>
                  </div>
                  <span style={{ color: 'var(--accent)', fontSize: '0.72rem', flexShrink: 0 }}>✓ Played</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </MotionConfig>
  );
}
