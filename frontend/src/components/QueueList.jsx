import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import QueueItemCard from './QueueItem';

export default function QueueList({ queue, onVote, onRemove, isOwner }) {
  if (queue.length === 0) {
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
      </div>
    </MotionConfig>
  );
}
