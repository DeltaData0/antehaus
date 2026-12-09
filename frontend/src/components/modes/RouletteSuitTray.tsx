import { motion } from 'motion/react';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { useGameStore } from '../../store/useGameStore';

const SUIT_OPTIONS: Array<{
  suit: 's' | 'h' | 'd' | 'c';
  symbol: string;
  label: string;
  colorClass: string;
  borderHover: string;
}> = [
  {
    suit: 's',
    symbol: '♠',
    label: 'Spades',
    colorClass: 'text-on-surface',
    borderHover: 'hover:border-primary/70',
  },
  {
    suit: 'h',
    symbol: '♥',
    label: 'Hearts',
    colorClass: 'text-[#e04848]',
    borderHover: 'hover:border-[#e04848]/75',
  },
  {
    suit: 'd',
    symbol: '♦',
    label: 'Diamonds',
    colorClass: 'text-[#e04848]',
    borderHover: 'hover:border-[#e04848]/75',
  },
  {
    suit: 'c',
    symbol: '♣',
    label: 'Clubs',
    colorClass: 'text-secondary',
    borderHover: 'hover:border-secondary/75',
  },
];

/**
 * Compact bottom tray for Roulette Flop's simultaneous blind suit selection.
 */
export function RouletteSuitTray({
  lockedSuit,
}: {
  lockedSuit: 's' | 'h' | 'd' | 'c' | null;
}) {
  const { submitRouletteSuit } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const isPausedStore = useGameStore((s) => s.isPaused);
  const bb = useGameStore((s) => s.room?.settings.big_blind ?? 20);
  const frozen = isPaused || isPausedStore;

  const pickedMeta = SUIT_OPTIONS.find((s) => s.suit === lockedSuit);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-1.5 bg-surface-container-lowest/95 backdrop-blur-xl border border-primary/60 rounded-xl px-3 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.92)] flex flex-col items-center gap-1.5 max-w-[94vw]"
    >
      <div className="flex items-center justify-between w-full gap-4">
        <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
          Roulette Flop • Pick Suit
        </span>
        <span className="font-stack-counter text-xs font-bold px-2 py-0.5 rounded-full bg-surface-container text-primary">
          {frozen ? 'PAUSED' : `${secondsLeft}s`}
        </span>
      </div>

      {pickedMeta ? (
        <div className="py-1.5 px-3 rounded-lg bg-surface-container-high border border-primary/40 flex items-center gap-2 text-xs">
          <span className={`text-lg leading-none ${pickedMeta.colorClass}`}>{pickedMeta.symbol}</span>
          <span className="text-on-surface font-medium">
            Locked in <strong className="text-primary">{pickedMeta.label}</strong> — waiting for table...
          </span>
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-1.5 w-full">
          {SUIT_OPTIONS.map((opt) => (
            <button
              key={opt.suit}
              type="button"
              disabled={frozen}
              onClick={() => submitRouletteSuit(opt.suit)}
              className={`flex flex-col items-center justify-center py-1.5 px-2.5 rounded-lg bg-surface-container-high hover:bg-surface-bright border border-outline-variant/40 ${opt.borderHover} transition-all disabled:opacity-40`}
            >
              <span className={`text-xl leading-none ${opt.colorClass}`}>{opt.symbol}</span>
              <span className="font-label-fine text-[9px] uppercase tracking-wider text-on-surface-variant mt-0.5">
                {opt.label}
              </span>
            </button>
          ))}
        </div>
      )}

      <p className="font-label-fine text-[9px] text-on-surface-muted text-center">
        0 = Pay ${bb} &amp; Fold · 1 = Safe · 2 = +${bb} ea Bounty · 3 = Win Pot!
      </p>
    </motion.div>
  );
}
