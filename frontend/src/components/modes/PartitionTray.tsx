import { useState } from 'react';
import { motion } from 'motion/react';
import { Card } from '../../store/types';
import { PlayingCard } from '../table/PlayingCard';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { useGameStore } from '../../store/useGameStore';

/**
 * Bottom-tray PokerPatti 3+2 partition UI.
 * Sits cleanly in the Hero Zone so community cards, pot, blinds, and opponent seats stay visible.
 */
export function PartitionTray({ cards }: { cards: Card[] }) {
  const { submitPartition } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const isPausedStore = useGameStore((s) => s.isPaused);
  const frozen = isPaused || isPausedStore;

  // Default assignment: first 3 in Teen Patti, last 2 in Hold'em; clicking swaps between zones
  const [tpIndices, setTpIndices] = useState<number[]>([0, 1, 2]);
  const [heIndices, setHeIndices] = useState<number[]>([3, 4]);
  const [swapSource, setSwapSource] = useState<{ group: 'tp' | 'he'; idx: number } | null>(null);

  const handleCardClick = (group: 'tp' | 'he', cardIdx: number) => {
    if (frozen) return;
    if (!swapSource) {
      setSwapSource({ group, idx: cardIdx });
      return;
    }
    if (swapSource.group === group && swapSource.idx === cardIdx) {
      setSwapSource(null);
      return;
    }
    if (swapSource.group === group) {
      // Re-select within same group
      setSwapSource({ group, idx: cardIdx });
      return;
    }

    // Swap one card from TP with one card from HE
    const tpCard = swapSource.group === 'tp' ? swapSource.idx : cardIdx;
    const heCard = swapSource.group === 'he' ? swapSource.idx : cardIdx;

    setTpIndices((prev) => prev.map((v) => (v === tpCard ? heCard : v)));
    setHeIndices((prev) => prev.map((v) => (v === heCard ? tpCard : v)));
    setSwapSource(null);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-2 bg-surface-container-lowest/95 backdrop-blur-xl border border-primary/50 rounded-xl px-4 py-3 shadow-[0_18px_45px_rgba(0,0,0,0.92)] flex flex-col items-center gap-2.5 max-w-[94vw]"
    >
      <div className="flex items-center justify-between w-full gap-4">
        <div className="flex flex-col">
          <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
            PokerPatti 3+2 Split • Before Reveal
          </span>
          <span className="font-body-md text-[10px] text-on-surface-variant">
            Click any card, then click a card in the other hand to swap
          </span>
        </div>
        <span className="font-stack-counter text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface-container text-primary">
          {frozen ? 'PAUSED' : `${secondsLeft}s`}
        </span>
      </div>

      <div className="flex items-center gap-4 flex-wrap justify-center">
        {/* 3-Card Teen Patti Group */}
        <div className="bg-surface-container-low/90 border border-primary/35 rounded-lg px-3 py-2 flex flex-col items-center gap-1.5">
          <span className="font-label-fine text-[9px] uppercase tracking-wider text-primary font-bold">
            Teen Patti (3)
          </span>
          <div className="flex items-center gap-2">
            {tpIndices.map((cardIdx) => {
              const card = cards[cardIdx];
              if (!card) return null;
              const isSelected = swapSource?.group === 'tp' && swapSource.idx === cardIdx;
              return (
                <motion.div key={card.code} layoutId={`pp-${card.code}`}>
                  <PlayingCard
                    card={card}
                    size="sm"
                    selected={isSelected}
                    onClick={() => handleCardClick('tp', cardIdx)}
                  />
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* 2-Card Hold'em Group */}
        <div className="bg-surface-container-low/90 border border-secondary/35 rounded-lg px-3 py-2 flex flex-col items-center gap-1.5">
          <span className="font-label-fine text-[9px] uppercase tracking-wider text-secondary font-bold">
            Hold&apos;em (2)
          </span>
          <div className="flex items-center gap-2">
            {heIndices.map((cardIdx) => {
              const card = cards[cardIdx];
              if (!card) return null;
              const isSelected = swapSource?.group === 'he' && swapSource.idx === cardIdx;
              return (
                <motion.div key={card.code} layoutId={`pp-${card.code}`}>
                  <PlayingCard
                    card={card}
                    size="sm"
                    selected={isSelected}
                    onClick={() => handleCardClick('he', cardIdx)}
                  />
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>

      <button
        type="button"
        disabled={frozen}
        onClick={() => submitPartition(tpIndices, heIndices)}
        className="w-full py-2 rounded-lg bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-wider font-bold shadow-lg hover:brightness-105 transition-all disabled:opacity-40"
      >
        Lock 3+2 Split
      </button>
    </motion.div>
  );
}

