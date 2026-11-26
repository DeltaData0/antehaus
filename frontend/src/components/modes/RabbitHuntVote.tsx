import { motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { MaterialIcon } from '../shared/MaterialIcon';

export function RabbitHuntVote() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const myRabbitVote = useGameStore((s) => s.myRabbitVote);
  const { voteRabbit } = useActions();
  const { secondsLeft, isPaused } = useTimer();

  const rv = room?.hand?.rabbit_vote;
  if (!room || !session || room.status !== 'rabbit_vote' || !rv || rv.resolved) return null;
  if (rv.eligible_voter_ids && !rv.eligible_voter_ids.includes(session.playerId)) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="fixed bottom-48 left-1/2 -translate-x-1/2 z-40 bg-surface-container-lowest/95 backdrop-blur-xl border border-primary/40 rounded-xl px-4 py-2.5 shadow-[0_12px_36px_rgba(0,0,0,0.85)] flex items-center gap-4 max-w-[calc(100vw-1.5rem)]"
    >
      <div className="flex items-center gap-2">
        <MaterialIcon name="visibility" className="text-primary text-[20px]" />
        <div>
          <div className="font-label-action text-xs text-primary font-bold uppercase tracking-wider">
            Rabbit Hunt Vote ({isPaused ? 'PAUSED' : `${secondsLeft}s`})
          </div>
          <div className="font-label-fine text-[10px] text-on-surface-variant">
            Reveal un-dealt board cards? Yes: {rv.yes_count}/{rv.required_yes} needed
          </div>
        </div>
      </div>

      {myRabbitVote === null ? (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isPaused}
            onClick={() => voteRabbit(true)}
            className="px-3 py-1.5 rounded-lg bg-secondary-container hover:bg-secondary text-secondary-fixed hover:text-on-secondary font-label-action text-[11px] font-bold uppercase disabled:opacity-40"
          >
            Yes
          </button>
          <button
            type="button"
            disabled={isPaused}
            onClick={() => voteRabbit(false)}
            className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-error-container text-on-surface-variant hover:text-on-error-container font-label-action text-[11px] font-bold uppercase disabled:opacity-40"
          >
            No
          </button>
        </div>
      ) : (
        <span className="px-2.5 py-1 rounded bg-surface-container text-secondary font-label-fine text-[10px] uppercase">
          Voted {myRabbitVote ? 'Yes' : 'No'}
        </span>
      )}
    </motion.div>
  );
}

