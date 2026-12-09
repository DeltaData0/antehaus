import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';

export function ActionConsole() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const { sendBetAction } = useActions();

  const hand = room?.hand;
  const isPaused = room?.status === 'paused';
  const isBettingPhase = Boolean(
    hand &&
      (hand.phase === 'preflop' ||
        hand.phase === 'flop' ||
        hand.phase === 'turn' ||
        hand.phase === 'river' ||
        hand.phase === 'predraw' ||
        hand.phase === 'postdraw')
  );
  const isMyTurn = Boolean(
    (room?.status === 'playing' || isPaused) &&
      isBettingPhase &&
      hand &&
      session &&
      hand.active_player_id === session.playerId &&
      hand.turn_info
  );
  const turn = hand?.turn_info;

  const minRaise = turn?.min_raise ?? 20;
  const maxRaise = turn?.max_raise ?? 100;
  const step = Math.max(1, room?.settings.small_blind ?? 10);

  const [betAmount, setBetAmount] = useState(minRaise);

  useEffect(() => {
    setBetAmount(minRaise);
  }, [minRaise, hand?.hand_number, hand?.phase]);

  if (!room || !hand || !isMyTurn || !turn) {
    return null;
  }

  const pot = Math.max(hand.pot_total, room.settings.big_blind);
  const clampBet = (val: number) => Math.min(maxRaise, Math.max(minRaise, Math.round(val)));

  const canCheck = turn.valid_actions.includes('check');
  const canCall = turn.valid_actions.includes('call');
  const canRaise = turn.can_raise;
  const canAllIn = turn.valid_actions.includes('all_in');

  const isAllInSlider = betAmount >= maxRaise;

  return (
    <div className="fixed bottom-1.5 md:bottom-3 left-1/2 -translate-x-1/2 md:translate-x-0 md:left-auto md:right-4 z-40 flex flex-col gap-1 md:gap-space-xs bg-surface-container-lowest/90 backdrop-blur-xl p-1.5 md:p-space-sm rounded-xl shadow-[0_16px_40px_rgba(0,0,0,0.9)] w-[calc(100vw-0.75rem)] md:w-[330px] max-w-[380px] border border-outline-variant/30">
      {/* Quick Bet Shortcuts */}
      <div className="grid grid-cols-4 gap-1.5">
        {[
          { label: '1/2 POT', val: clampBet(pot * 0.5) },
          { label: '3/4 POT', val: clampBet(pot * 0.75) },
          { label: 'POT', val: clampBet(pot) },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={isPaused || !canRaise}
            onClick={() => setBetAmount(item.val)}
            className="py-1 px-1 rounded bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface font-label-action text-[10px] transition-colors text-center disabled:opacity-40"
          >
            {item.label} <span className="block text-[9px] opacity-70">{item.val.toLocaleString()}</span>
          </button>
        ))}

        <button
          type="button"
          disabled={isPaused || (!canRaise && !canAllIn)}
          onClick={() => setBetAmount(maxRaise)}
          className="py-1 px-1 rounded bg-surface-container hover:bg-surface-container-high text-primary hover:text-primary-fixed font-label-action text-[10px] transition-colors text-center font-bold disabled:opacity-40"
        >
          ALL-IN <span className="block text-[9px] opacity-70">{maxRaise.toLocaleString()}</span>
        </button>
      </div>

      {/* Interactive Bet Slider & Numeric Readout */}
      <div className="flex items-center gap-space-sm py-1">
        <input
          type="range"
          min={minRaise}
          max={Math.max(minRaise, maxRaise)}
          step={step}
          disabled={isPaused || !canRaise || maxRaise <= minRaise}
          value={betAmount}
          onChange={(e) => setBetAmount(Number(e.target.value))}
          className="w-full accent-primary h-1 bg-surface-container-highest rounded-lg cursor-pointer disabled:opacity-40"
        />
        <div className="bg-surface-container-low px-2 py-0.5 rounded flex items-center gap-1 flex-shrink-0 min-w-[78px] justify-end border border-outline-variant/25">
          <span className="font-label-fine text-[9px] text-outline">$</span>
          <input
            type="number"
            min={minRaise}
            max={maxRaise}
            disabled={isPaused || !canRaise}
            value={betAmount}
            onChange={(e) => setBetAmount(clampBet(Number(e.target.value) || minRaise))}
            className="w-14 bg-transparent text-right font-stack-counter text-xs text-primary font-bold focus:outline-none"
          />
        </div>
      </div>

      {/* Primary Action Buttons */}
      <div className="grid grid-cols-3 gap-space-xs pt-0.5">
        <button
          type="button"
          disabled={isPaused}
          onClick={() => sendBetAction('fold')}
          className="py-2 md:py-2.5 px-space-sm rounded bg-surface-container hover:bg-error-container text-error hover:text-on-error-container font-label-action text-xs font-bold transition-all uppercase tracking-wider flex flex-col items-center justify-center disabled:opacity-40"
        >
          <span>Fold</span>
        </button>

        {canCheck ? (
          <button
            type="button"
            disabled={isPaused}
            onClick={() => sendBetAction('check')}
            className="py-2 md:py-2.5 px-space-sm rounded bg-secondary-container hover:bg-secondary text-secondary-fixed hover:text-on-secondary font-label-action text-xs font-bold transition-all uppercase tracking-wider flex flex-col items-center justify-center shadow-md disabled:opacity-40"
          >
            <span>Check</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={isPaused || !canCall}
            onClick={() => sendBetAction('call')}
            className="py-2 md:py-2.5 px-space-sm rounded bg-secondary-container hover:bg-secondary text-secondary-fixed hover:text-on-secondary font-label-action text-xs font-bold transition-all uppercase tracking-wider flex flex-col items-center justify-center shadow-md disabled:opacity-40"
          >
            <span>Call {turn.to_call.toLocaleString()}</span>
          </button>
        )}

        <button
          type="button"
          disabled={isPaused || (!canRaise && !canAllIn)}
          onClick={() =>
            isAllInSlider || !canRaise
              ? sendBetAction('all_in')
              : sendBetAction('raise', betAmount)
          }
          className="py-2 md:py-2.5 px-space-sm rounded bg-primary-container hover:bg-primary text-on-primary font-label-action text-xs font-bold transition-all uppercase tracking-wider flex flex-col items-center justify-center shadow-lg disabled:opacity-40"
        >
          <span>
            {!canRaise && canAllIn
              ? `All-In ${maxRaise.toLocaleString()}`
              : isAllInSlider
                ? `All-In ${betAmount.toLocaleString()}`
                : `Raise ${betAmount.toLocaleString()}`}
          </span>
        </button>
      </div>
    </div>
  );
}

