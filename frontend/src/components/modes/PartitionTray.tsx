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

function blackjackPreview(cards: Card[]): string | null {
  if (cards.length === 0) return null;
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    if (c.rank === 14) {
      total += 11;
      aces += 1;
    } else if (c.rank >= 10) {
      total += 10;
    } else {
      total += c.rank;
    }
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total === 21 ? '21!' : `${total}`;
}

/**
 * Bottom-tray 2-zone partition UI for PokerPatti (3+2), 555/777/999 (3+2),
 * Poker 21 (2+2), and 7 Card Double (5+2).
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
  const isPoker21 = mode === 'poker21';
  const isHiLoHoldem = mode === 'hilo_holdem';
  const isSevenDouble = mode === 'seven_card_double';
  const frontCount = isPoker21 || isHiLoHoldem ? 2 : isSevenDouble ? 5 : 3;

  const [tpIndices, setTpIndices] = useState<number[]>(() =>
    Array.from({ length: frontCount }, (_, i) => i)
  );
  const [heIndices, setHeIndices] = useState<number[]>(() => [frontCount, frontCount + 1]);
  const [swapSource, setSwapSource] = useState<{ group: 'tp' | 'he'; idx: number } | null>(null);

  const previewTarget = useMemo(() => {
    if (targetNum === null) return null;
    const frontCards = tpIndices.map((i) => cards[i]).filter((c): c is Card => Boolean(c));
    return bestTargetPreview(frontCards, targetNum);
  }, [targetNum, tpIndices, cards]);

  const previewBj = useMemo(() => {
    if (!isPoker21) return null;
    const frontCards = tpIndices.map((i) => cards[i]).filter((c): c is Card => Boolean(c));
    return blackjackPreview(frontCards);
  }, [isPoker21, tpIndices, cards]);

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
            {isPoker21
              ? 'Poker 21 (2+2 Split)'
              : isHiLoHoldem
                ? 'Hi-Lo Hold\'em (2+2 Split)'
                : isSevenDouble
                  ? '7 Card Double (5+2 Split)'
                  : targetNum
                    ? `${targetNum} (3+2) Split`
                    : 'PokerPatti 3+2 Split'}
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
        {/* Front Group (Teen Patti / 555 / 777 / 999 / Blackjack 21 / Low Hold'em / 5-Card Poker) */}
        <div className="bg-surface-container-low/90 border border-primary/35 rounded-lg px-2.5 py-1.5 flex flex-col items-center gap-1">
          <div className="flex items-center gap-1.5">
            <span className="font-label-fine text-[9px] uppercase tracking-wider text-primary font-bold">
              {isPoker21
                ? 'Blackjack (2)'
                : isHiLoHoldem
                  ? 'Low Hold\'em (2)'
                  : isSevenDouble
                    ? 'In-Hand Poker (5)'
                    : targetNum
                      ? `${targetNum} (3)`
                      : 'Teen Patti (3)'}
            </span>
            {previewTarget && (
              <span className="font-stack-counter text-[10px] px-1.5 py-0.2 rounded bg-primary/20 text-primary font-bold">
                {previewTarget.num} ({previewTarget.dist === 0 ? 'Exact!' : `±${previewTarget.dist}`})
              </span>
            )}
            {previewBj && (
              <span className="font-stack-counter text-[10px] px-1.5 py-0.2 rounded bg-primary/20 text-primary font-bold">
                {previewBj}
              </span>
            )}
          </div>
          <div className={`flex items-center ${isSevenDouble ? 'gap-1' : 'gap-1.5'}`}>
            {tpIndices.map((cardIdx) => {
              const card = cards[cardIdx];
              if (!card) return null;
              const isSelected = swapSource?.group === 'tp' && swapSource.idx === cardIdx;
              return (
                <motion.div key={`${cardIdx}-${card.code}`} layoutId={`pp-${cardIdx}`}>
                  <PlayingCard
                    card={card}
                    size="sm"
                    selected={isSelected}
                    className={isSevenDouble ? '!w-7 md:!w-8' : '!w-8 md:!w-9'}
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
            {isHiLoHoldem ? 'High Hold\'em (2)' : 'Hold\'em (2)'}
          </span>
          <div className="flex items-center gap-1.5">
            {heIndices.map((cardIdx) => {
              const card = cards[cardIdx];
              if (!card) return null;
              const isSelected = swapSource?.group === 'he' && swapSource.idx === cardIdx;
              return (
                <motion.div key={`${cardIdx}-${card.code}`} layoutId={`pp-${cardIdx}`}>
                  <PlayingCard
                    card={card}
                    size="sm"
                    selected={isSelected}
                    className={isSevenDouble ? '!w-7 md:!w-8' : '!w-8 md:!w-9'}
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
        {isPoker21
          ? 'Lock 2+2 Split'
          : isHiLoHoldem
            ? 'Lock Hi-Lo 2+2 Split'
            : isSevenDouble
              ? 'Lock 5+2 Split'
              : 'Lock 3+2 Split'}
      </button>
    </motion.div>
  );
}

