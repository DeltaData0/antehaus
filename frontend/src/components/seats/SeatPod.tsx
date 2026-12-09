import { motion } from 'motion/react';
import { Card, PlayerProjection, ShowdownPayload } from '../../store/types';
import { useGameStore } from '../../store/useGameStore';
import { CardBack, PlayingCard } from '../table/PlayingCard';
import { TimerRing } from './TimerRing';
import { DealerButton } from '../shared/DealerButton';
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
  const hand = useGameStore((s) => s.room?.hand);
  const roomMode = useGameStore((s) => s.room?.game_mode);
  const mode = hand?.mode ?? roomMode;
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

  const isSplitMode =
    mode === 'pokerpatti' ||
    mode === 'poker21' ||
    mode === 'hilo_holdem' ||
    mode === 'five55' ||
    mode === 'seven77' ||
    mode === 'nine99' ||
    mode === 'seven_card_double' ||
    mode === 'three_two_one';
  const isStagedReveal = hand?.phase === 'reveal' && Boolean(hand.current_reveal_stage);
  const activeStage =
    hand?.phase === 'reveal' || hand?.phase === 'showdown' ? hand.current_reveal_stage : null;
  const stageIdx = hand?.reveal_stage_index ?? (activeStage?.stage_index ?? 0);
  const stageWinners = new Set(activeStage?.winners ?? []);
  const isStageWinner = Boolean(activeStage && stageWinners.has(player.player_id));
  const highlightCodes = new Set(activeStage?.winning_card_codes ?? []);
  const actionBadge = useGameStore((s) => s.seatBadges[player.player_id]);

  let usedPillCards: Card[] = [];
  let pokerCards: Card[] = [];
  let unrevealedBacks = 0;

  if (mode === 'three_two_one' && revealedCards?.split_hands && revealedCards.split_hands.length > 0) {
    const groups = revealedCards.split_hands;
    const activeGroupIdx = isStagedReveal ? stageIdx : groups.length - 1;
    usedPillCards = groups.slice(0, activeGroupIdx).flat();
    pokerCards = groups[activeGroupIdx] ?? [];
    if (isStagedReveal && usedPillCards.length === 0) {
      unrevealedBacks = Math.max(0, player.card_count - pokerCards.length);
    }
  } else if (
    isSplitMode &&
    revealedCards &&
    ((revealedCards.tp_hand && revealedCards.tp_hand.length > 0) ||
      (revealedCards.he_hand && revealedCards.he_hand.length > 0))
  ) {
    if (isStagedReveal && stageIdx === 0) {
      // Stage 0 of multimodes: Hold'em cards shown above pillbox; future 3 cards stay hidden as backs
      pokerCards = revealedCards.he_hand ?? [];
      usedPillCards = [];
      unrevealedBacks = Math.max(0, player.card_count - pokerCards.length);
    } else {
      // Stage 1 (or settled showdown): Hold'em used cards move inside pillbar; TP/Target sits above
      usedPillCards = revealedCards.he_hand ?? [];
      pokerCards = revealedCards.tp_hand ?? [];
    }
  } else {
    pokerCards = revealedCards?.cards ?? [];
  }

  const teasedCards: Card[] =
    pokerCards.length === 0 && usedPillCards.length === 0 ? (player.teased_cards ?? []) : [];
  const abovePillCards = pokerCards.length > 0 ? pokerCards : teasedCards;
  const isShowingTeasedOnly = pokerCards.length === 0 && teasedCards.length > 0;
  if (isShowingTeasedOnly) {
    unrevealedBacks = Math.max(0, player.card_count - teasedCards.length);
  }

  const hasAnyReveal = usedPillCards.length > 0 || pokerCards.length > 0 || teasedCards.length > 0;
  const podHighlighted = isStagedReveal ? isStageWinner : isWinner;

  return (
    <motion.div
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: isFolded || isSittingOut ? (hasAnyReveal ? 0.85 : 0.6) : 1 }}
      className="relative flex flex-col items-center"
    >
      {/* Active Turn Warm Overhead Radial Spotlight */}
      {isActiveTurn && (
        <div
          className="absolute -inset-6 rounded-full pointer-events-none z-0 transition-opacity duration-300"
          style={{
            background:
              'radial-gradient(circle, rgba(242,202,80,0.26) 0%, rgba(242,202,80,0.08) 45%, transparent 72%)',
          }}
        />
      )}
      {/* Current Pot Hand or Mid-Hand Teased Cards displayed above the pillbox */}
      {abovePillCards.length > 0 && (
        <div
          className={`flex items-center -space-x-2.5 md:-space-x-2 mb-1.5 z-10 transition-opacity ${
            isFolded ? 'opacity-65' : ''
          }`}
        >
          {abovePillCards.slice(0, 7).map((c, idx) => {
            const count = Math.min(abovePillCards.length, 7);
            const mid = (count - 1) / 2;
            const angle = (idx - mid) * 5;
            return (
              <div
                key={c.code}
                style={{ transform: `rotate(${angle}deg)` }}
                className="origin-bottom flex-shrink-0"
              >
                <PlayingCard
                  card={c}
                  size="sm"
                  index={idx}
                  flipOnMount={isShowingTeasedOnly}
                  badge={isShowingTeasedOnly && idx === 0 ? 'Teased' : undefined}
                  highlighted={!isShowingTeasedOnly && isStageWinner && highlightCodes.has(c.code)}
                />
              </div>
            );
          })}
        </div>
      )}

      <div
        data-seat-anchor={player.player_id}
        className={`relative px-1.5 md:px-space-sm py-1 md:py-1.5 rounded-lg flex items-center gap-1 md:gap-space-sm min-w-[100px] md:min-w-[148px] ${
          usedPillCards.length > 3
            ? 'max-w-[205px] md:max-w-[265px]'
            : usedPillCards.length > 0
              ? 'max-w-[175px] md:max-w-[235px]'
              : 'max-w-[135px] md:max-w-[185px]'
        } border transition-all ${
          isActiveTurn
            ? 'bg-surface-container border-primary/70 shadow-[0_12px_28px_rgba(0,0,0,0.85),0_0_16px_rgba(242,202,80,0.22)]'
            : podHighlighted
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

        {/* Used cards sit inside the pillbox; otherwise status badges or face-down backs */}
        {usedPillCards.length > 0 ? (
          <div
            className={`flex ${usedPillCards.length > 3 ? '-space-x-2.5 md:-space-x-2' : '-space-x-1 md:-space-x-1.5'} ml-auto flex-shrink-0`}
            title="Used Cards"
          >
            {usedPillCards.slice(0, 5).map((c) => (
              <PlayingCard
                key={c.code}
                card={c}
                size="sm"
                className="flex-shrink-0 !w-5 !h-8 md:!w-6 md:!h-9"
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
        ) : unrevealedBacks > 0 ? (
          <CardBack count={unrevealedBacks} />
        ) : !hasAnyReveal && player.card_count > 0 ? (
          <CardBack count={Math.min(player.card_count, 6)} />
        ) : null}

        {actionBadge && (
          <motion.span
            key={actionBadge.label}
            initial={{ scale: 0.75, opacity: 0, y: 4 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            className={`absolute -top-2.5 right-1.5 z-20 px-1.5 py-0.5 rounded-full font-label-fine text-[8px] font-bold uppercase tracking-wider shadow-md border ${
              actionBadge.tone === 'gold'
                ? 'bg-primary text-on-primary border-primary-fixed/70'
                : actionBadge.tone === 'emerald'
                  ? 'bg-secondary text-on-secondary border-secondary-fixed/60'
                  : actionBadge.tone === 'error'
                    ? 'bg-error-container text-on-error-container border-error/60'
                    : 'bg-surface-container-highest text-on-surface-variant border-outline-variant/50'
            }`}
          >
            {actionBadge.label}
          </motion.span>
        )}

        {isAllIn && !actionBadge && (
          <span className="absolute -top-2 left-2 bg-error-container text-on-error-container border border-error/50 font-label-fine text-[8px] px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
            All-In
          </span>
        )}

        {hand?.mode === 'roulette_flop' && player.chosen_suit ? (
          <span
            className={`absolute -top-2.5 left-1.5 z-20 px-1.5 py-0.5 rounded-full font-label-fine text-[9px] font-bold shadow-md border bg-surface-container-lowest border-primary/45 ${
              player.chosen_suit === 'h' || player.chosen_suit === 'd'
                ? 'text-[#ff7878]'
                : player.chosen_suit === 'c'
                  ? 'text-secondary'
                  : 'text-primary'
            }`}
            title="Roulette Suit Vote"
          >
            {player.chosen_suit === 's'
              ? '♠'
              : player.chosen_suit === 'h'
                ? '♥'
                : player.chosen_suit === 'd'
                  ? '♦'
                  : '♣'}
          </span>
        ) : hand?.phase === 'roulette_suit' && player.has_acted_intermediate && !isFolded ? (
          <span className="absolute -top-2.5 left-1.5 z-20 px-1.5 py-0.5 rounded-full font-label-fine text-[8px] font-bold uppercase tracking-wider shadow bg-surface-container-highest text-primary/90 border border-primary/35">
            LOCKED
          </span>
        ) : null}

        {usedPillCards.length > 0 && (isFolded || isSittingOut) && (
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

          {isDealer && <DealerButton />}
        </motion.div>
      )}
    </motion.div>
  );
}

