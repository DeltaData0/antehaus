import { useEffect } from 'react';
import { PreActionChoice, useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';

const BETTING_PHASES = new Set(['preflop', 'flop', 'turn', 'river', 'predraw', 'postdraw']);

/**
 * Off-turn pre-action toggles ("Check / Fold", "Call Any", "Auto-Stand")
 * docked in the bottom-right corner and auto-executed when Hero's turn arrives.
 */
export function PreActionBar() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const preAction = useGameStore((s) => s.preAction);
  const setPreAction = useGameStore((s) => s.setPreAction);
  const { sendBetAction, submitBlackjackAction } = useActions();

  const hand = room?.hand;
  const phase = hand?.phase ?? '';
  const me = room?.players.find((p) => p.player_id === session?.playerId);
  const isPlaying = room?.status === 'playing';
  const isPaused = room?.status === 'paused';

  const isBetting = BETTING_PHASES.has(phase);
  const isBlackjack = phase === 'blackjack_hit';
  const isMyTurn = Boolean(hand && session && hand.active_player_id === session.playerId);

  // Execute queued pre-action cleanly the moment Hero's turn becomes active
  useEffect(() => {
    if (!isPlaying || isPaused || !isMyTurn || preAction === 'none' || !hand) return;

    if (isBetting && hand.turn_info) {
      const valid = hand.turn_info.valid_actions;
      const canCheck = valid.includes('check');
      const canCall = valid.includes('call');
      const canAllIn = valid.includes('all_in');

      if (preAction === 'check_fold') {
        setPreAction('none');
        sendBetAction(canCheck ? 'check' : 'fold');
      } else if (preAction === 'call_any') {
        setPreAction('none');
        if (canCheck) {
          sendBetAction('check');
        } else if (canCall) {
          sendBetAction('call');
        } else if (canAllIn) {
          sendBetAction('all_in');
        }
      }
      return;
    }

    if (isBlackjack && preAction === 'auto_stand') {
      setPreAction('none');
      submitBlackjackAction('stand');
    }
  }, [
    isPlaying,
    isPaused,
    isMyTurn,
    preAction,
    hand,
    isBetting,
    isBlackjack,
    setPreAction,
    sendBetAction,
    submitBlackjackAction,
  ]);

  if (!room || !hand || !me || (!isPlaying && !isPaused)) return null;
  if (isMyTurn) return null;

  const canPreActBetting = isBetting && me.status === 'seated' && me.stack > 0;
  const canPreActBj = isBlackjack && (me.status === 'seated' || me.status === 'all_in');
  if (!canPreActBetting && !canPreActBj) return null;

  const toggle = (choice: Exclude<PreActionChoice, 'none'>) => {
    setPreAction(preAction === choice ? 'none' : choice);
  };

  return (
    <div className="fixed bottom-2 right-3 md:bottom-4 md:right-4 z-30 flex items-center gap-1.5 bg-surface-container-lowest/90 backdrop-blur-md px-2 py-1.5 rounded-xl border border-outline-variant/35 shadow-[0_10px_28px_rgba(0,0,0,0.85)]">
      {canPreActBetting && (
        <>
          <button
            type="button"
            onClick={() => toggle('check_fold')}
            className={`px-2.5 py-1.5 rounded-lg font-label-action text-[10px] md:text-xs uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 border ${
              preAction === 'check_fold'
                ? 'bg-primary text-on-primary border-primary shadow'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant border-outline-variant/30'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-sm border flex items-center justify-center text-[8px] ${
                preAction === 'check_fold'
                  ? 'border-on-primary bg-on-primary/15'
                  : 'border-outline'
              }`}
            >
              {preAction === 'check_fold' ? '✓' : ''}
            </span>
            Check / Fold
          </button>

          <button
            type="button"
            onClick={() => toggle('call_any')}
            className={`px-2.5 py-1.5 rounded-lg font-label-action text-[10px] md:text-xs uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 border ${
              preAction === 'call_any'
                ? 'bg-secondary text-on-secondary border-secondary shadow'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant border-outline-variant/30'
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-sm border flex items-center justify-center text-[8px] ${
                preAction === 'call_any'
                  ? 'border-on-secondary bg-on-secondary/15'
                  : 'border-outline'
              }`}
            >
              {preAction === 'call_any' ? '✓' : ''}
            </span>
            Call Any
          </button>
        </>
      )}

      {canPreActBj && (
        <button
          type="button"
          onClick={() => toggle('auto_stand')}
          className={`px-2.5 py-1.5 rounded-lg font-label-action text-[10px] md:text-xs uppercase tracking-wider font-bold transition-all flex items-center gap-1.5 border ${
            preAction === 'auto_stand'
              ? 'bg-primary text-on-primary border-primary shadow'
              : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant border-outline-variant/30'
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-sm border flex items-center justify-center text-[8px] ${
              preAction === 'auto_stand'
                ? 'border-on-primary bg-on-primary/15'
                : 'border-outline'
            }`}
          >
            {preAction === 'auto_stand' ? '✓' : ''}
          </span>
          Auto-Stand
        </button>
      )}
    </div>
  );
}
