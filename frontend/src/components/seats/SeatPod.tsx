import { motion } from 'motion/react';
import { Card, PlayerProjection, ShowdownPayload } from '../../store/types';
import { useGameStore } from '../../store/useGameStore';
import { CardBack, PlayingCard } from '../table/PlayingCard';
import { TimerRing } from './TimerRing';
import { chipMoveVariants } from '../../animations/presets';

type RevealedHand = ShowdownPayload['revealed_hands'][string];

interface SeatPodProps {
  player: PlayerProjection;
  isActiveTurn: boolean;
  isDealer: boolean;
  isWinner: boolean;
  revealedCards?: RevealedHand;
}

export function SeatPod({
  player,
  isActiveTurn,
  isDealer,
  isWinner,
  revealedCards,
}: SeatPodProps) {
  const mode = useGameStore((s) => s.room?.hand?.mode ?? s.room?.game_mode);
  const initials = player.display_name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isFolded = player.status === 'folded';
  const isSittingOut = player.status === 'sitting_out';
  const isWaitingNext = player.status === 'waiting_next_hand';
  const isAllIn = player.status === 'all_in';

  const hasPartitionedSplit = Boolean(
    revealedCards &&
      ((revealedCards.tp_hand && revealedCards.tp_hand.length > 0) ||
        (revealedCards.he_hand && revealedCards.he_hand.length > 0))
  );
  const split321: Card[] = revealedCards?.split_hands ? revealedCards.split_hands.flat() : [];
  const tpCards: Card[] = hasPartitionedSplit ? (revealedCards?.tp_hand ?? []) : [];
  const pokerCards: Card[] = hasPartitionedSplit
    ? (revealedCards?.he_hand ?? [])
    : split321.length > 0
      ? split321
      : (revealedCards?.cards ?? []);
  const hasAnyReveal = tpCards.length > 0 || pokerCards.length > 0;

  return (
    <motion.div
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: isFolded || isSittingOut ? (hasAnyReveal ? 0.85 : 0.6) : 1 }}
      className="flex flex-col items-center"
    >
      {/* Poker Hand displayed on the table above the pillbox (all game modes) */}
      {pokerCards.length > 0 && (
        <div
          className={`flex items-center -space-x-2.5 md:-space-x-2 mb-1.5 z-10 transition-opacity ${
            isFolded ? 'opacity-65' : ''
          }`}
        >
          {pokerCards.slice(0, 6).map((c, idx) => {
            const count = Math.min(pokerCards.length, 6);
            const mid = (count - 1) / 2;
            const angle = (idx - mid) * 5;
            return (
              <div
                key={c.code}
                style={{ transform: `rotate(${angle}deg)` }}
                className="origin-bottom flex-shrink-0"
              >
                <PlayingCard card={c} size="sm" index={idx} />
              </div>
            );
          })}
        </div>
      )}

      <div
        className={`relative px-1.5 md:px-space-sm py-1 md:py-1.5 rounded-lg flex items-center gap-1 md:gap-space-sm min-w-[100px] md:min-w-[148px] ${
          tpCards.length > 0 ? 'max-w-[175px] md:max-w-[235px]' : 'max-w-[135px] md:max-w-[185px]'
        } border transition-all ${
          isActiveTurn
            ? 'bg-surface-container border-primary/70 shadow-[0_12px_28px_rgba(0,0,0,0.85),0_0_16px_rgba(242,202,80,0.22)]'
            : isWinner
              ? 'bg-surface-container border-secondary shadow-[0_0_20px_rgba(166,208,189,0.4)]'
              : isFolded
                ? 'bg-surface-container-lowest border-outline-variant/20 shadow-md'
                : 'bg-surface-container-low border-outline-variant/30 shadow-[0_8px_20px_rgba(0,0,0,0.7)]'
        }`}
      >
        {isActiveTurn ? (
          <TimerRing initials={initials} isTurnActive />
        ) : (
          <div
            className={`w-6 h-6 md:w-8 md:h-8 rounded-full bg-surface-container-high flex items-center justify-center flex-shrink-0 text-[9px] md:text-[10px] font-label-action font-bold ${
              isFolded ? 'grayscale text-on-surface-variant' : 'text-primary'
            }`}
          >
            {initials}
          </div>
        )}

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1">
            <span
              className={`font-label-action text-[9px] md:text-[11px] truncate font-semibold ${
                isActiveTurn ? 'text-primary font-bold' : 'text-on-surface'
              }`}
            >
              {player.display_name}
            </span>
            {isActiveTurn && <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping flex-shrink-0" />}
            {!player.connected && (
              <span
                title="Reconnecting"
                className="w-1.5 h-1.5 rounded-full bg-error flex-shrink-0"
              />
            )}
          </div>
          <span
            className={`font-stack-counter text-[10px] md:text-xs font-bold ${
              isFolded ? 'text-on-surface-variant' : 'text-primary'
            }`}
          >
            {player.stack.toLocaleString()}
          </span>
        </div>

        {/* Front 3-card hand stays in the pillbox; otherwise status badges or face-down backs */}
        {tpCards.length > 0 ? (
          <div
            className="flex -space-x-1 md:-space-x-1.5 ml-auto flex-shrink-0"
            title={
              mode === 'five55'
                ? '555 Target Hand'
                : mode === 'seven77'
                  ? '777 Target Hand'
                  : mode === 'nine99'
                    ? '999 Target Hand'
                    : 'Teen Patti Hand'
            }
          >
            {tpCards.slice(0, 3).map((c) => (
              <PlayingCard
                key={c.code}
                card={c}
                size="sm"
                className="flex-shrink-0 !w-5 !h-8 md:!w-6 md:!h-9 !p-0.5 [&_div]:!text-[8px] md:[&_div]:!text-[9px] [&_div:nth-child(2)]:!text-[10px] md:[&_div:nth-child(2)]:!text-xs"
              />
            ))}
          </div>
        ) : isFolded ? (
          <div className="ml-auto bg-surface-container-highest px-1.5 py-0.5 rounded text-[9px] font-label-fine uppercase text-on-surface-variant font-bold flex-shrink-0">
            FOLD
          </div>
        ) : isSittingOut ? (
          <div className="ml-auto bg-surface-container-highest px-1.5 py-0.5 rounded text-[9px] font-label-fine uppercase text-outline font-bold flex-shrink-0">
            {player.stack <= 0 ? 'BUST' : 'OUT'}
          </div>
        ) : isWaitingNext ? (
          <div className="ml-auto bg-secondary-container/70 px-1.5 py-0.5 rounded text-[8px] font-label-fine uppercase text-secondary-fixed font-bold flex-shrink-0">
            NEXT
          </div>
        ) : !hasAnyReveal && player.card_count > 0 ? (
          <CardBack count={Math.min(player.card_count, 6)} />
        ) : null}

        {isAllIn && (
          <span className="absolute -top-2 left-2 bg-error-container text-on-error-container border border-error/50 font-label-fine text-[8px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
            All-In
          </span>
        )}

        {tpCards.length > 0 && (isFolded || isSittingOut) && (
          <span className="absolute -bottom-2 right-2 bg-surface-container-highest text-outline border border-outline-variant/40 font-label-fine text-[8px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
            {isFolded ? 'FOLD' : player.stack <= 0 ? 'BUST' : 'OUT'}
          </span>
        )}
      </div>

      {/* Bet Pill & Dealer Puck */}
      {(player.current_bet > 0 || isDealer) && (
        <motion.div
          variants={chipMoveVariants}
          initial="initial"
          animate="animate"
          className="mt-2 flex items-center gap-1.5"
        >
          {player.current_bet > 0 && (
            <div
              className={`px-2 py-0.5 rounded-full flex items-center gap-1 shadow-md ${
                isActiveTurn
                  ? 'bg-primary-container shadow-[0_0_12px_rgba(212,175,55,0.4)]'
                  : 'bg-surface-container-lowest/90 border border-outline-variant/25'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isActiveTurn ? 'bg-on-primary-container animate-pulse' : 'bg-secondary'
                }`}
              />
              <span
                className={`font-stack-counter text-[11px] font-bold ${
                  isActiveTurn ? 'text-on-primary' : 'text-on-surface'
                }`}
              >
                {player.current_bet.toLocaleString()}
              </span>
            </div>
          )}

          {isDealer && (
            <div className="w-5 h-5 rounded-full bg-primary text-on-primary font-bold font-label-fine text-[10px] flex items-center justify-center shadow-lg">
              D
            </div>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}

