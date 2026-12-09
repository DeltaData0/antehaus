import { useEffect } from 'react';
import { PreActionChoice, useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';

const BETTING_PHASES = new Set(['preflop', 'flop', 'turn', 'river', 'predraw', 'postdraw']);

/**
 * Off-turn pre-move bar ("Fold", "Check" / "Call X", and "Auto-Stand" in Blackjack Mayhem).
 * Uses the exact fixed bounds and 3-column grid button dimensions of ActionConsole so
 * pre-move buttons occupy the identical positions and sizes as active turn buttons.
 */
export function PreActionBar() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const preAction = useGameStore((s) => s.preAction);
  const preActionCallAmount = useGameStore((s) => s.preActionCallAmount);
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

  const rawToCall = hand?.betting_info?.my_to_call ?? 0;
  const exactCall = me ? Math.min(me.stack, Math.max(0, rawToCall)) : 0;

  // Auto-cancel queued Check or Call X if the price increases before Hero's turn
  useEffect(() => {
    if (!isBetting || isMyTurn || preAction === 'none') return;
    if (preAction === 'check' && exactCall > 0) {
      setPreAction('none');
    } else if (
      preAction === 'call_exact' &&
      (exactCall <= 0 || preActionCallAmount === null || exactCall !== preActionCallAmount)
    ) {
      setPreAction('none');
    }
  }, [isBetting, isMyTurn, preAction, exactCall, preActionCallAmount, setPreAction]);

  // Execute queued pre-action cleanly the moment Hero's turn becomes active
  useEffect(() => {
    if (!isPlaying || isPaused || !isMyTurn || preAction === 'none' || !hand || !me) return;

    if (isBetting && hand.turn_info) {
      const valid = hand.turn_info.valid_actions;
      const canCheck = valid.includes('check');
      const canCall = valid.includes('call');
      const canAllIn = valid.includes('all_in');
      const activeCall = Math.min(me.stack, Math.max(0, hand.turn_info.to_call));

      if (preAction === 'fold') {
        setPreAction('none');
        sendBetAction('fold');
      } else if (preAction === 'check') {
        setPreAction('none');
        if (canCheck) {
          sendBetAction('check');
        }
      } else if (preAction === 'call_exact') {
        setPreAction('none');
        if (!canCheck && preActionCallAmount !== null && activeCall === preActionCallAmount) {
          if (canCall) {
            sendBetAction('call');
          } else if (canAllIn) {
            sendBetAction('all_in');
          }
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
    preActionCallAmount,
    hand,
    me,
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

  const toggle = (choice: Exclude<PreActionChoice, 'none'>, callAmt?: number) => {
    if (preAction === choice) {
      setPreAction('none');
    } else {
      setPreAction(choice, callAmt ?? null);
    }
  };

  return (
    <div className="fixed bottom-1.5 md:bottom-3 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-4 z-40 flex flex-col gap-1 md:gap-space-xs bg-surface-container-lowest/90 backdrop-blur-xl p-1.5 md:p-space-sm rounded-xl shadow-[0_16px_40px_rgba(0,0,0,0.9)] w-[calc(100vw-0.75rem)] md:w-[330px] max-w-[380px] border border-outline-variant/30">
      {canPreActBetting && (
        <div className="grid grid-cols-3 gap-space-xs pt-0.5">
          <button
            type="button"
            onClick={() => toggle('fold')}
            className={`py-2 md:py-2.5 px-space-sm rounded font-label-action text-xs font-bold transition-all uppercase tracking-wider flex flex-col items-center justify-center border ${
              preAction === 'fold'
                ? 'bg-error-container text-on-error-container border-error shadow-md ring-1 ring-error/70'
                : 'bg-surface-container hover:bg-error-container/70 text-error hover:text-on-error-container border-outline-variant/25'
            }`}
          >
            <span>{preAction === 'fold' ? '✓ Fold' : 'Fold'}</span>
          </button>

          {exactCall === 0 ? (
            <button
              type="button"
              onClick={() => toggle('check')}
              className={`py-2 md:py-2.5 px-space-sm rounded font-label-action text-xs font-bold transition-all uppercase tracking-wider flex flex-col items-center justify-center shadow-md border ${
                preAction === 'check'
                  ? 'bg-secondary text-on-secondary border-secondary-fixed ring-1 ring-secondary-fixed/70'
                  : 'bg-secondary-container/80 hover:bg-secondary text-secondary-fixed hover:text-on-secondary border-outline-variant/25'
              }`}
            >
              <span>{preAction === 'check' ? '✓ Check' : 'Check'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => toggle('call_exact', exactCall)}
              className={`py-2 md:py-2.5 px-space-sm rounded font-label-action text-xs font-bold transition-all uppercase tracking-wider flex flex-col items-center justify-center shadow-md border ${
                preAction === 'call_exact'
                  ? 'bg-secondary text-on-secondary border-secondary-fixed ring-1 ring-secondary-fixed/70'
                  : 'bg-secondary-container/80 hover:bg-secondary text-secondary-fixed hover:text-on-secondary border-outline-variant/25'
              }`}
            >
              <span>
                {preAction === 'call_exact'
                  ? `✓ Call ${exactCall.toLocaleString()}`
                  : `Call ${exactCall.toLocaleString()}`}
              </span>
            </button>
          )}

          <div
            aria-hidden="true"
            className="invisible py-2 md:py-2.5 px-space-sm rounded font-label-action text-xs font-bold"
          >
            <span>&nbsp;</span>
          </div>
        </div>
      )}

      {canPreActBj && (
        <div className="grid grid-cols-3 gap-space-xs pt-0.5">
          <div aria-hidden="true" className="invisible py-2 md:py-2.5 px-space-sm text-xs" />
          <button
            type="button"
            onClick={() => toggle('auto_stand')}
            className={`col-span-2 py-2 md:py-2.5 px-space-sm rounded font-label-action text-xs font-bold transition-all uppercase tracking-wider flex items-center justify-center gap-1.5 border ${
              preAction === 'auto_stand'
                ? 'bg-primary text-on-primary border-primary shadow'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant border-outline-variant/30'
            }`}
          >
            <span>{preAction === 'auto_stand' ? '✓ Auto-Stand' : 'Auto-Stand'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
