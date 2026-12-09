import { motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { MaterialIcon } from '../shared/MaterialIcon';

const RANK_LABELS: Record<number, string> = {
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

function formatRank(rank: number): string {
  return RANK_LABELS[rank] ?? String(rank);
}

/**
 * Pre-deal modal for Kill Card mode: Dealer picks 1 of 13 ranks (2–A) before cards are dealt.
 */
export function KillCardOverlay() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const { selectKillCard } = useActions();
  const { secondsLeft, isPaused } = useTimer();

  const killSel = room?.kill_selection;
  if (!room || !session || room.status !== 'kill_card_select' || !killSel) return null;

  const isDealer = killSel.dealer_id === session.playerId;
  const bb = room.settings.big_blind;

  if (!isDealer) {
    return (
      <div className="fixed inset-0 z-40 bg-surface-container-lowest/70 backdrop-blur-sm flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md bg-surface-container-low border border-primary/40 rounded-2xl p-6 text-center shadow-[0_24px_60px_rgba(0,0,0,0.9)]"
        >
          <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-surface-container flex items-center justify-center border border-primary/40">
            <MaterialIcon name="target" className="text-primary text-2xl animate-pulse" />
          </div>
          <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
            Kill Card • Pre-Deal Pick
          </span>
          <h2 className="font-headline-md text-xl text-on-surface mt-1">
            Dealer Choosing Kill Card
          </h2>
          <p className="text-xs text-on-surface-variant mt-2">
            Waiting for <strong className="text-primary">{killSel.dealer_name}</strong> (Dealer) to
            pick 1 of 13 ranks...
          </p>
          <span className="inline-block mt-4 font-stack-counter text-xs font-bold px-3 py-1 rounded-full bg-surface-container text-primary">
            {isPaused ? 'PAUSED' : `${secondsLeft}s`}
          </span>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 bg-surface-container-lowest/75 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-lg bg-surface-container-low border border-primary/50 rounded-2xl p-5 shadow-[0_24px_60px_rgba(0,0,0,0.9)]"
      >
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
              Kill Card • Dealer Selection
            </span>
            <h2 className="font-headline-md text-xl text-on-surface">
              Pick the Kill Rank (2–A)
            </h2>
            <p className="text-[11px] text-on-surface-variant mt-0.5">
              Anyone winning the hand while holding this rank collects +${bb} from every dealt player.
            </p>
          </div>
          <span className="font-stack-counter text-xs font-bold px-3 py-1 rounded-full bg-surface-container text-primary shrink-0">
            {isPaused ? 'PAUSED' : `${secondsLeft}s`}
          </span>
        </div>

        <div className="grid grid-cols-5 sm:grid-cols-7 gap-2 mt-3">
          {killSel.ranks.map((rank) => {
            const label = formatRank(rank);
            const isFace = rank >= 11;
            return (
              <button
                key={rank}
                type="button"
                disabled={isPaused}
                onClick={() => selectKillCard(rank)}
                className={`py-2.5 rounded-xl border font-display text-lg font-bold transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-[0_0_16px_rgba(242,202,80,0.3)] disabled:opacity-50 ${
                  isFace
                    ? 'bg-surface-container-high border-primary/40 text-primary'
                    : 'bg-surface-container border-outline-variant/35 text-on-surface'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}
