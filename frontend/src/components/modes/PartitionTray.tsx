import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Card, GameModeName } from '../../store/types';
import { PlayingCard } from '../table/PlayingCard';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { useGameStore } from '../../store/useGameStore';

function cardDigit777(card: Card): number {
  if (card.rank === 14) return 1;
  if (card.rank >= 10) return 0;
  return card.rank;
}

function bestTargetPreview(cards: Card[], target: number): { num: string; dist: number } | null {
  if (cards.length !== 3) return null;
  const d = cards.map(cardDigit777);
  const perms = [
    [d[0], d[1], d[2]],
    [d[0], d[2], d[1]],
    [d[1], d[0], d[2]],
    [d[1], d[2], d[0]],
    [d[2], d[0], d[1]],
    [d[2], d[1], d[0]],
  ];
  let bestVal = 0;
  let bestDist = Infinity;
  for (const [a, b, c] of perms) {
    const val = a * 100 + b * 10 + c;
    const dist = Math.abs(val - target);
    if (dist < bestDist) {
      bestDist = dist;
      bestVal = val;
    }
  }
  return { num: String(bestVal).padStart(3, '0'), dist: bestDist };
}

/**
 * Bottom-tray 3+2 partition UI for PokerPatti and 555/777/999 modes.
 * Sits cleanly in the Hero Zone so community cards, pot, blinds, and opponent seats stay visible.
 */
export function PartitionTray({
  cards,
  mode = 'pokerpatti',
}: {
  cards: Card[];
  mode?: GameModeName;
}) {
  const { submitPartition, updatePartitionDraft } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const isPausedStore = useGameStore((s) => s.isPaused);
  const frozen = isPaused || isPausedStore;
  const targetNum = mode === 'five55' ? 555 : mode === 'seven77' ? 777 : mode === 'nine99' ? 999 : null;

  // Default assignment: first 3 in front hand (Teen Patti / 555 / 777 / 999), last 2 in Hold'em; clicking swaps between zones
  const [tpIndices, setTpIndices] = useState<number[]>([0, 1, 2]);
  const [heIndices, setHeIndices] = useState<number[]>([3, 4]);
  const [swapSource, setSwapSource] = useState<{ group: 'tp' | 'he'; idx: number } | null>(null);

  const previewTarget = useMemo(() => {
    if (targetNum === null) return null;
    const frontCards = tpIndices.map((i) => cards[i]).filter((c): c is Card => Boolean(c));
    return bestTargetPreview(frontCards, targetNum);
  }, [targetNum, tpIndices, cards]);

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

    // Swap one card from TP with one card from HE and sync draft to backend for timeout safety
    const tpCard = swapSource.group === 'tp' ? swapSource.idx : cardIdx;
    const heCard = swapSource.group === 'he' ? swapSource.idx : cardIdx;

    const nextTp = tpIndices.map((v) => (v === tpCard ? heCard : v));
    const nextHe = heIndices.map((v) => (v === heCard ? tpCard : v));
    setTpIndices(nextTp);
    setHeIndices(nextHe);
    setSwapSource(null);
    updatePartitionDraft(nextTp, nextHe);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-1 bg-surface-container-lowest/95 backdrop-blur-xl border border-primary/50 rounded-xl px-3 py-2 shadow-[0_18px_45px_rgba(0,0,0,0.92)] flex flex-col items-center gap-1.5 max-w-[94vw]"
    >
      <div className="flex items-center justify-between w-full gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
            {targetNum ? `${targetNum} (3+2) Split` : 'PokerPatti 3+2 Split'}
          </span>
          <span className="font-body-md text-[10px] text-on-surface-variant hidden sm:inline">
            • Click cards across zones to swap
          </span>
        </div>
        <span className="font-stack-counter text-xs font-bold px-2 py-0.5 rounded-full bg-surface-container text-primary">
          {frozen ? 'PAUSED' : `${secondsLeft}s`}
        </span>
      </div>

      <div className="flex items-center gap-2.5 md:gap-3 flex-wrap justify-center">
        {/* 3-Card Front Group (Teen Patti or 555/777/999) */}
        <div className="bg-surface-container-low/90 border border-primary/35 rounded-lg px-2.5 py-1.5 flex flex-col items-center gap-1">
          <div className="flex items-center gap-1.5">
            <span className="font-label-fine text-[9px] uppercase tracking-wider text-primary font-bold">
              {targetNum ? `${targetNum} (3)` : 'Teen Patti (3)'}
            </span>
            {previewTarget && (
              <span className="font-stack-counter text-[10px] px-1.5 py-0.2 rounded bg-primary/20 text-primary font-bold">
                {previewTarget.num} ({previewTarget.dist === 0 ? 'Exact!' : `±${previewTarget.dist}`})
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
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
                    className="!w-8 md:!w-9"
                    onClick={() => handleCardClick('tp', cardIdx)}
                  />
                </motion.div>
              );
            })}
          </div>
        </div>

        {/* 2-Card Hold'em Group */}
        <div className="bg-surface-container-low/90 border border-secondary/35 rounded-lg px-2.5 py-1.5 flex flex-col items-center gap-1">
          <span className="font-label-fine text-[9px] uppercase tracking-wider text-secondary font-bold">
            Hold&apos;em (2)
          </span>
          <div className="flex items-center gap-1.5">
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
                    className="!w-8 md:!w-9"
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
        className="w-full py-1.5 rounded-lg bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-wider font-bold shadow-lg hover:brightness-105 transition-all disabled:opacity-40"
      >
        Lock 3+2 Split
      </button>
    </motion.div>
  );
}

