import { useState } from 'react';
import { motion } from 'motion/react';
import { Card } from '../../store/types';
import { PlayingCard } from '../table/PlayingCard';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { useGameStore } from '../../store/useGameStore';

const BOARD_LABELS = ['B1 (3+2)', 'B2 (2+3)', 'B3 (1+4)'];

/**
 * Bottom-tray 3+2+1 partition UI for 3-2-1 Split Pot.
 * Players assign 3 cards to Board 1, 2 to Board 2, and 1 to Board 3 before reveal.
 */
export function Partition321Tray({ cards }: { cards: Card[] }) {
  const { submitPartition321, updatePartition321Draft } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const isPausedStore = useGameStore((s) => s.isPaused);
  const frozen = isPaused || isPausedStore;

  const [groups, setGroups] = useState<number[][]>([[0, 1, 2], [3, 4], [5]]);
  const [swapSource, setSwapSource] = useState<{ groupIdx: number; cardIdx: number } | null>(null);

  const handleCardClick = (groupIdx: number, cardIdx: number) => {
    if (frozen) return;
    if (!swapSource) {
      setSwapSource({ groupIdx, cardIdx });
      return;
    }
    if (swapSource.groupIdx === groupIdx && swapSource.cardIdx === cardIdx) {
      setSwapSource(null);
      return;
    }
    if (swapSource.groupIdx === groupIdx) {
      setSwapSource({ groupIdx, cardIdx });
      return;
    }

    const srcCard = swapSource.cardIdx;
    const dstCard = cardIdx;
    const nextGroups = groups.map((grp, gi) => {
      if (gi === swapSource.groupIdx) return grp.map((v) => (v === srcCard ? dstCard : v));
      if (gi === groupIdx) return grp.map((v) => (v === dstCard ? srcCard : v));
      return grp;
    });
    setGroups(nextGroups);
    setSwapSource(null);
    updatePartition321Draft(nextGroups);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-1 bg-surface-container-lowest/95 backdrop-blur-xl border border-primary/50 rounded-xl px-2.5 md:px-3 py-1.5 shadow-[0_18px_45px_rgba(0,0,0,0.92)] flex flex-col items-center gap-1 max-w-[96vw]"
    >
      <div className="flex items-center justify-between w-full gap-3">
        <div className="flex items-center gap-2">
          <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
            3-2-1 Split
          </span>
          <span className="font-body-md text-[10px] text-on-surface-variant hidden sm:inline">
            • Click cards across boards to swap
          </span>
        </div>
        <span className="font-stack-counter text-xs font-bold px-2 py-0.5 rounded-full bg-surface-container text-primary flex-shrink-0">
          {frozen ? 'PAUSED' : `${secondsLeft}s`}
        </span>
      </div>

      <div className="flex items-center gap-2 md:gap-2.5 flex-wrap md:flex-nowrap justify-center">
        {groups.map((grp, gi) => (
          <div
            key={gi}
            className="bg-surface-container-low/90 border border-primary/30 rounded-lg px-2 py-1 flex flex-col items-center gap-1"
          >
            <span className="font-label-fine text-[9px] uppercase tracking-wider text-primary font-bold">
              {BOARD_LABELS[gi]}
            </span>
            <div className="flex items-center gap-1">
              {grp.map((cardIdx) => {
                const card = cards[cardIdx];
                if (!card) return null;
                const isSelected =
                  swapSource?.groupIdx === gi && swapSource.cardIdx === cardIdx;
                return (
                  <motion.div key={`${cardIdx}-${card.code}`} layoutId={`p321-${cardIdx}`}>
                    <PlayingCard
                      card={card}
                      size="sm"
                      selected={isSelected}
                      className="!w-7 md:!w-8"
                      onClick={() => handleCardClick(gi, cardIdx)}
                    />
                  </motion.div>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        disabled={frozen}
        onClick={() => submitPartition321(groups)}
        className="w-full py-1.5 rounded-lg bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-wider font-bold shadow-lg hover:brightness-105 transition-all disabled:opacity-40"
      >
        Lock 3+2+1 Split
      </button>
    </motion.div>
  );
}

