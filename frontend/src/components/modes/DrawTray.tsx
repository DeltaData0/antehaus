import { useState } from 'react';
import { motion } from 'motion/react';
import { Card } from '../../store/types';
import { PlayingCard } from '../table/PlayingCard';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { useGameStore } from '../../store/useGameStore';

/**
 * Bottom-tray 5 Card Draw exchange UI.
 * Lets players pick 0 to 5 cards to swap for fresh cards from the deck.
 */
export function DrawTray({ cards }: { cards: Card[] }) {
  const { submitDraw } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const isPausedStore = useGameStore((s) => s.isPaused);
  const [selected, setSelected] = useState<number[]>([]);

  const frozen = isPaused || isPausedStore;

  const toggleIndex = (idx: number) => {
    if (frozen) return;
    setSelected((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-2 bg-surface-container-lowest/95 backdrop-blur-xl border border-primary/50 rounded-xl px-3 md:px-4 py-3 shadow-[0_16px_40px_rgba(0,0,0,0.9)] flex flex-col items-center gap-2.5 max-w-[94vw]"
    >
      <div className="flex items-center justify-between w-full gap-4">
        <div className="flex flex-col">
          <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
            5 Card Draw • Swap up to 5 Cards
          </span>
          <span className="font-body-md text-[10px] text-on-surface-variant">
            Tap cards to mark for replacement, or keep all cards to stand pat
          </span>
        </div>
        <span className="font-stack-counter text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-container text-primary flex-shrink-0">
          {frozen ? 'PAUSED' : `${secondsLeft}s`}
        </span>
      </div>

      <div className="flex items-center gap-1.5 md:gap-2.5 flex-wrap justify-center">
        {cards.map((card, idx) => {
          const marked = selected.includes(idx);
          return (
            <PlayingCard
              key={`${idx}-${card.code}`}
              card={card}
              size="md"
              index={idx}
              selected={marked}
              badge={marked ? 'Swap' : undefined}
              onClick={() => toggleIndex(idx)}
            />
          );
        })}
      </div>

      <button
        type="button"
        disabled={frozen}
        onClick={() => submitDraw(selected)}
        className="w-full py-2 rounded-lg bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-wider font-bold shadow-lg hover:brightness-105 transition-all disabled:opacity-40"
      >
        {selected.length === 0
          ? 'Stand Pat (Keep All 5 Cards)'
          : `Swap ${selected.length} Card${selected.length > 1 ? 's' : ''}`}
      </button>
    </motion.div>
  );
}

