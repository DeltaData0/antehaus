import { motion } from 'motion/react';
import { BlackjackInfo, Card } from '../../store/types';
import { PlayingCard } from '../table/PlayingCard';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { useGameStore } from '../../store/useGameStore';

/**
 * Compact bottom tray shown during Blackjack Mayhem's Hit/Stand turn.
 * Natural 21 still allows choosing between Hit (for 3rd card) or Stand (to claim BB bounty).
 */
export function BlackjackHitTray({
  cards,
  info,
}: {
  cards: Card[];
  info: BlackjackInfo;
}) {
  const { submitBlackjackAction } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const isPausedStore = useGameStore((s) => s.isPaused);
  const bb = useGameStore((s) => s.room?.settings.big_blind ?? 20);
  const frozen = isPaused || isPausedStore;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-1.5 bg-surface-container-lowest/95 backdrop-blur-xl border border-primary/60 rounded-xl px-3 py-2 shadow-[0_16px_40px_rgba(0,0,0,0.92)] flex flex-col items-center gap-1.5 max-w-[94vw]"
    >
      <div className="flex items-center justify-between w-full gap-4">
        <div className="flex items-center gap-2">
          <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
            Blackjack Mayhem
          </span>
          <span
            className={`font-stack-counter text-xs font-bold px-2 py-0.2 rounded-full ${
              info.is_21
                ? 'bg-primary text-on-primary'
                : 'bg-secondary-container text-secondary-fixed'
            }`}
          >
            Total: {info.desc}
          </span>
        </div>
        <span className="font-stack-counter text-xs font-bold px-2 py-0.5 rounded-full bg-surface-container text-primary">
          {frozen ? 'PAUSED' : `${secondsLeft}s`}
        </span>
      </div>

      <div className="flex items-center gap-1.5 flex-wrap justify-center">
        {cards.map((card, idx) => (
          <PlayingCard
            key={`bj-${idx}-${card.code}`}
            card={card}
            size="sm"
            index={idx}
            className="!w-8 md:!w-10"
          />
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 w-full">
        <button
          type="button"
          disabled={frozen || !info.can_hit}
          onClick={() => submitBlackjackAction('hit')}
          className="py-1.5 px-3 rounded-lg bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-wider font-bold shadow hover:brightness-105 transition-all disabled:opacity-40"
        >
          Hit (Draw 1)
        </button>
        <button
          type="button"
          disabled={frozen}
          onClick={() => submitBlackjackAction('stand')}
          className={`py-1.5 px-3 rounded-lg font-label-action text-xs uppercase tracking-wider font-bold transition-all disabled:opacity-40 border ${
            info.is_21
              ? 'bg-secondary text-on-secondary border-primary shadow-[0_0_16px_rgba(242,202,80,0.45)]'
              : 'bg-surface-container-high hover:bg-surface-bright text-on-surface border-outline-variant/40'
          }`}
        >
          {info.is_21 ? `Stand (+$${bb} Bounty)` : `Stand (${info.total})`}
        </button>
      </div>
    </motion.div>
  );
}
