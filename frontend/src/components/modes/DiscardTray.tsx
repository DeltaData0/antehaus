import { useState } from 'react';
import { motion } from 'motion/react';
import { Card } from '../../store/types';
import { PlayingCard } from '../table/PlayingCard';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { useGameStore } from '../../store/useGameStore';

export function DiscardTray({ cards }: { cards: Card[] }) {
  const { submitDiscard } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const isPausedStore = useGameStore((s) => s.isPaused);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const frozen = isPaused || isPausedStore;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-1 bg-surface-container-lowest/95 backdrop-blur-xl border border-primary/50 rounded-xl px-3 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.9)] flex flex-col items-center gap-1.5"
    >
      <div className="flex items-center justify-between w-full gap-4">
        <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
          Crazy Pineapple • Discard 1 Card
        </span>
        <span className="font-label-numeric text-xs font-bold px-2 py-0.5 rounded-full bg-surface-container text-primary">
          {frozen ? 'PAUSED' : `${secondsLeft}s`}
        </span>
      </div>

      <div className="flex items-center gap-2">
        {cards.map((card, idx) => (
          <PlayingCard
            key={`${idx}-${card.code}`}
            card={card}
            size="sm"
            index={idx}
            selected={selectedIdx === idx}
            badge={selectedIdx === idx ? 'Discard' : undefined}
            className="!w-8 md:!w-10"
            onClick={() => !frozen && setSelectedIdx(idx)}
          />
        ))}
      </div>

      <button
        type="button"
        disabled={frozen || selectedIdx === null}
        onClick={() => selectedIdx !== null && submitDiscard(selectedIdx)}
        className="w-full py-1.5 rounded-lg bg-primary-container hover:bg-primary text-on-primary font-label-action text-xs uppercase tracking-wider font-bold transition-all disabled:opacity-40"
      >
        {selectedIdx === null ? 'Select 1 Card to Discard' : 'Confirm Discard Face-Down'}
      </button>
    </motion.div>
  );
}

