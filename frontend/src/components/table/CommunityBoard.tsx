import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Card } from '../../store/types';
import { CardFaceContent, PlayingCard, useCachedCardSrc } from './PlayingCard';
import { PotDisplay } from './PotDisplay';
import { useGameStore } from '../../store/useGameStore';

const SLOT_LABELS = ['FLOP', 'FLOP', 'FLOP', 'TURN', 'RIVER'];
const TICTACTOE_GRID_SLOTS: Array<{ dealIdx: number; label: string }> = [
  { dealIdx: 0, label: 'FLOP' },
  { dealIdx: 4, label: 'TURN' },
  { dealIdx: 1, label: 'FLOP' },
  { dealIdx: 5, label: 'TURN' },
  { dealIdx: 8, label: 'RIVER' },
  { dealIdx: 6, label: 'TURN' },
  { dealIdx: 2, label: 'FLOP' },
  { dealIdx: 7, label: 'TURN' },
  { dealIdx: 3, label: 'FLOP' },
];
const KILL_RANK_LABELS: Record<number, string> = {
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

interface CommunityCardSlotProps {
  card?: Card;
  slotLabel: string;
  compactTag: boolean;
  size: 'sm' | 'md';
  dimsClass: string;
  flipDelay: number;
  highlighted?: boolean;
  isRabbit?: boolean;
}

/**
 * Persistent double-sided 3D community slot: mounts facedown (/cards/BACK.png)
 * during active hands and flips smoothly in-place when revealed.
 */
function CommunityCardSlot({
  card,
  slotLabel,
  compactTag,
  size,
  dimsClass,
  flipDelay,
  highlighted = false,
  isRabbit = false,
}: CommunityCardSlotProps) {
  const { imgSrc: backSrc } = useCachedCardSrc('/cards/BACK.png');

  const [flipState, setFlipState] = useState<{
    cardCode: string | null;
    wasMountedFaceUp: boolean;
    delay: number;
  }>(() => ({
    cardCode: card?.code ?? null,
    wasMountedFaceUp: Boolean(card),
    delay: 0,
  }));

  const currentCode = card?.code ?? null;
  if (currentCode !== flipState.cardCode) {
    setFlipState({
      cardCode: currentCode,
      wasMountedFaceUp: false,
      delay: card ? flipDelay : 0,
    });
  }

  const isFaceUp = Boolean(card);
  const shouldPlayFlipFx = isFaceUp && !flipState.wasMountedFaceUp;
  const tagText = compactTag ? slotLabel[0] : slotLabel;

  return (
    <div
      title={card ? card.code : slotLabel}
      style={{ perspective: 900 }}
      className={`relative select-none transition-transform duration-200 ${dimsClass} ${
        highlighted ? '-translate-y-1.5 scale-105 z-20' : ''
      }`}
    >
      <motion.div
        initial={{ rotateY: flipState.wasMountedFaceUp ? 0 : 180, scale: 1, y: 0 }}
        animate={
          isFaceUp
            ? shouldPlayFlipFx
              ? { rotateY: 0, scale: [1, 1.06, 1], y: [0, -5, 0] }
              : { rotateY: 0, scale: 1, y: 0 }
            : { rotateY: 180, scale: 1, y: 0 }
        }
        transition={{
          rotateY: {
            duration: 0.52,
            delay: flipState.delay,
            ease: [0.22, 1, 0.36, 1],
          },
          scale: {
            duration: 0.52,
            times: [0, 0.48, 1],
            delay: flipState.delay,
            ease: [0.22, 1, 0.36, 1],
          },
          y: {
            duration: 0.52,
            times: [0, 0.48, 1],
            delay: flipState.delay,
            ease: [0.22, 1, 0.36, 1],
          },
        }}
        style={{ transformStyle: 'preserve-3d', transformOrigin: 'center center' }}
        className="relative w-full h-full will-change-transform"
      >
        {/* Warm gold edge glint during the 180 -> 0 turn */}
        {shouldPlayFlipFx && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: [0, 0.85, 0], scale: [0.95, 1.14, 1.02] }}
            transition={{
              duration: 0.52,
              times: [0, 0.45, 1],
              delay: flipState.delay,
              ease: 'easeOut',
            }}
            className="absolute -inset-1.5 rounded-[8px] pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(242, 202, 80, 0.48) 0%, rgba(242, 202, 80, 0.14) 55%, transparent 78%)',
            }}
          />
        )}

        {/* Front Face (rotateY 0deg) */}
        <div
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
          }}
          className={`absolute inset-0 rounded-[5px] bg-[#faf8f5] flex items-center justify-center ${
            highlighted
              ? 'ring-[3px] ring-primary shadow-[0_0_24px_rgba(242,202,80,0.95)]'
              : isRabbit
                ? 'ring-2 ring-primary/80 shadow-[0_5px_12px_rgba(0,0,0,0.65)]'
                : 'shadow-[0_5px_12px_rgba(0,0,0,0.65)]'
          }`}
        >
          {card && (
            <CardFaceContent
              card={card}
              size={size}
              badge={isRabbit ? 'Rabbit' : undefined}
            />
          )}
        </div>

        {/* Back Face Placeholder (rotateY 180deg) */}
        <div
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: 'rotateY(180deg)',
          }}
          className="absolute inset-0 rounded-[5px] bg-[#163f31] border border-primary/35 overflow-hidden shadow-[0_5px_12px_rgba(0,0,0,0.65)]"
        >
          <img
            src={backSrc}
            alt={`${slotLabel} placeholder`}
            draggable={false}
            loading="eager"
            decoding="async"
            style={{ imageRendering: '-webkit-optimize-contrast' }}
            className="w-full h-full object-cover select-none pointer-events-none"
          />
          <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 px-1 rounded bg-black/55 backdrop-blur-[1px] font-label-fine text-[6px] md:text-[7px] uppercase tracking-wider text-primary/80 leading-tight pointer-events-none">
            {tagText}
          </span>
        </div>
      </motion.div>
    </div>
  );
}

export function CommunityBoard() {
  const room = useGameStore((s) => s.room);
  const hand = room?.hand;

  const activeMode = hand?.mode ?? room?.game_mode;
  const communityCards: Card[] = hand?.community_cards ?? [];
  const rabbitCards: Card[] = hand?.rabbit_revealed_cards ?? [];
  const potTotal = hand?.pot_total ?? 0;
  const sidePots = hand?.side_pots ?? [];

  const hideCommunitySlots =
    (activeMode === 'five_card_draw' || activeMode === 'deuce_wild_draw') &&
    communityCards.length === 0 &&
    rabbitCards.length === 0;
  const gbuBadRank =
    hand?.gbu_info && hand.gbu_info.revealed >= 2 ? hand.gbu_info.cards[1]?.card?.rank ?? null : null;

  const expectedBoardCount =
    activeMode === 'three_two_one' ? 3 : activeMode === 'double_pot' ? 2 : 1;
  const boards: Card[][] =
    hand?.community_boards && hand.community_boards.length > 0
      ? hand.community_boards
      : expectedBoardCount > 1
        ? Array.from({ length: expectedBoardCount }, () => [])
        : [communityCards];

  const rabbitBoards: Card[][] =
    hand?.rabbit_revealed_boards && hand.rabbit_revealed_boards.length > 0
      ? hand.rabbit_revealed_boards
      : [rabbitCards];

  const isTicTacToe = activeMode === 'tictactoe';
  const isMultiBoard = boards.length > 1;
  const isThreeRowLayout = boards.length >= 3 || isTicTacToe;
  const activeStage =
    hand?.phase === 'reveal' || hand?.phase === 'showdown' ? hand.current_reveal_stage : null;
  const highlightCodes = new Set(activeStage?.winning_card_codes ?? []);
  const slotDimsClass =
    isThreeRowLayout
      ? 'w-9 sm:w-10 md:w-[clamp(42px,6.8vh,56px)] aspect-[25/36]'
      : boards.length === 2
        ? 'w-8 md:w-11 aspect-[25/36]'
        : 'w-10 md:w-14 aspect-[25/36]';

  const visibleCounts = boards.map((b, bi) => b.length + (rabbitBoards[bi]?.length ?? 0));
  const countsKey = `${hand?.hand_number ?? 'idle'}:${visibleCounts.join(',')}`;
  const [prevTrack, setPrevTrack] = useState<{
    handNumber: number | undefined;
    counts: number[];
  }>(() => ({
    handNumber: hand?.hand_number,
    counts: visibleCounts,
  }));

  useEffect(() => {
    setPrevTrack({
      handNumber: hand?.hand_number,
      counts: visibleCounts,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countsKey]);

  const tttBoardCards = boards[0] ?? [];
  const tttRabbitCards = rabbitBoards[0] ?? [];
  const tttPrevCount = prevTrack.handNumber === hand?.hand_number ? (prevTrack.counts[0] ?? 0) : 0;
  const tttBatchSize = (visibleCounts[0] ?? 0) - tttPrevCount;

  return (
    <div
      className={`relative z-10 flex flex-col items-center ${
        isThreeRowLayout ? 'gap-1 md:gap-1.5' : 'gap-1 md:gap-space-sm'
      }`}
    >
      <div className="flex items-center gap-2 flex-wrap justify-center">
        <PotDisplay potTotal={potTotal} sidePots={sidePots} compact={isThreeRowLayout} />
        {hand?.kill_rank != null && (
          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-surface-container-lowest/90 border border-primary/55 shadow-[0_0_12px_rgba(242,202,80,0.22)]">
            <span className="font-label-fine text-[8px] md:text-[9px] uppercase tracking-wider text-on-surface-variant">
              Kill Card
            </span>
            <span className="font-display text-xs md:text-sm font-bold text-primary leading-none">
              {KILL_RANK_LABELS[hand.kill_rank] ?? String(hand.kill_rank)}
            </span>
          </div>
        )}
        {hand?.phase === 'roulette_reveal' && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#f2ca50]/15 border border-[#f2ca50]/50 font-label-fine text-[8px] md:text-[9px] uppercase tracking-wider text-primary font-bold animate-pulse">
            Roulette Flop...
          </span>
        )}
        {hand?.elevator_info?.pending && hand.elevator_info.dropped_card && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/60 font-label-fine text-[8px] md:text-[9px] uppercase tracking-wider text-amber-300 font-bold animate-pulse">
            Elevator Drop: {hand.elevator_info.dropped_card.code}
          </span>
        )}
        {hand?.phase === 'mega_draft' && hand.mega_info && (
          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#f2ca50]/15 border border-[#f2ca50]/50 font-label-fine text-[8px] md:text-[9px] uppercase tracking-wider text-primary font-bold animate-pulse">
            Draft R{hand.mega_info.draft_round}/2 •{' '}
            {room?.players.find((p) => p.player_id === hand.mega_info?.active_drafter_id)
              ?.display_name ?? 'Player'}{' '}
            Picking
          </span>
        )}
      </div>

      {/* The Good, Bad, Ugly 3-Card Fate Strip */}
      {hand?.gbu_info && (
        <div className="flex items-center gap-1.5 md:gap-2 mt-0.5">
          {hand.gbu_info.cards.map((slot) => {
            const roleMeta =
              slot.role === 'good'
                ? { title: 'GOOD (WILD)', border: 'border-[#f2ca50]/70 text-primary' }
                : slot.role === 'bad'
                  ? { title: 'BAD (DEAD)', border: 'border-red-400/70 text-red-300' }
                  : { title: 'UGLY (OUT)', border: 'border-amber-400/70 text-amber-300' };
            return (
              <div key={`gbu-${slot.role}`} className="flex flex-col items-center gap-0.5">
                {slot.card ? (
                  <PlayingCard
                    card={slot.card}
                    size="sm"
                    className={`!w-7 !h-10 md:!w-9 md:!h-[52px] border ${roleMeta.border}`}
                  />
                ) : (
                  <div className="w-7 h-10 md:w-9 md:h-[52px] rounded bg-surface-container-lowest border border-outline-variant/40 overflow-hidden shadow">
                    <img src="/cards/BACK.png" alt={roleMeta.title} className="w-full h-full object-cover opacity-85" />
                  </div>
                )}
                <span className={`font-label-fine text-[7px] md:text-[8px] uppercase font-bold ${roleMeta.border.split(' ')[1]}`}>
                  {roleMeta.title}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {!hideCommunitySlots && isTicTacToe ? (
        <div className="grid grid-cols-3 gap-1 md:gap-1.5 mt-0.5">
          {TICTACTOE_GRID_SLOTS.map(({ dealIdx, label }, gridIdx) => {
            if (!hand) {
              return (
                <div
                  key={`ttt-idle-${gridIdx}`}
                  className={`${slotDimsClass} rounded bg-surface-container-lowest/40 border border-outline-variant/20 flex flex-col items-center justify-center shadow-inner`}
                >
                  <span className="font-label-fine text-[7px] md:text-[9px] uppercase tracking-widest text-primary/50">
                    {label[0]}
                  </span>
                </div>
              );
            }

            const dealtCard = tttBoardCards[dealIdx];
            const rabbitOffset = dealIdx - tttBoardCards.length;
            const rabbitCard = !dealtCard && rabbitOffset >= 0 ? tttRabbitCards[rabbitOffset] : undefined;
            const slotCard = dealtCard ?? rabbitCard;
            const isHighlighted = Boolean(
              dealtCard &&
                activeStage &&
                (activeStage.board_index === null || activeStage.board_index === 0) &&
                highlightCodes.has(dealtCard.code)
            );
            const flipDelay =
              slotCard && tttBatchSize > 1 ? Math.max(0, dealIdx - tttPrevCount) * 0.1 : 0;

            return (
              <CommunityCardSlot
                key={`ttt-${hand.hand_number}-${gridIdx}`}
                card={slotCard}
                slotLabel={label}
                compactTag
                size="sm"
                dimsClass={slotDimsClass}
                flipDelay={flipDelay}
                highlighted={isHighlighted}
                isRabbit={Boolean(rabbitCard)}
              />
            );
          })}
        </div>
      ) : !hideCommunitySlots ? (
        <div
          className={`flex flex-col items-center ${
            boards.length >= 3 ? 'gap-1 md:gap-1.5' : 'gap-1 md:gap-1.5'
          } mt-0.5`}
        >
          {boards.map((boardCards, bi) => {
            const rCards = rabbitBoards[bi] ?? [];
            const isDimmedBoard = Boolean(
              hand?.phase === 'reveal' &&
              activeStage &&
              activeStage.board_index !== null &&
              activeStage.board_index !== bi
            );
            const prevCount =
              prevTrack.handNumber === hand?.hand_number ? (prevTrack.counts[bi] ?? 0) : 0;
            const currentCount = visibleCounts[bi] ?? 0;
            const batchSize = currentCount - prevCount;

            return (
              <div
                key={`board-${bi}`}
                className={`flex items-center gap-1 md:gap-1.5 justify-center transition-opacity ${
                  isDimmedBoard ? 'opacity-45' : ''
                }`}
              >
                {isMultiBoard && (
                  <span
                    className={`font-label-fine text-[8px] md:text-[9px] uppercase font-bold px-1.5 py-0.5 rounded border ${
                      activeStage?.board_index === bi
                        ? 'text-on-primary bg-primary border-primary'
                        : 'text-primary/75 bg-surface-container-lowest/70 border-primary/25'
                    }`}
                  >
                    B{bi + 1}
                  </span>
                )}
                {SLOT_LABELS.map((slotLabel, idx) => {
                  if (!hand) {
                    return (
                      <div
                        key={`idle-slot-b${bi}-${idx}`}
                        className={`${slotDimsClass} rounded bg-surface-container-lowest/40 border border-outline-variant/20 flex flex-col items-center justify-center shadow-inner`}
                      >
                        <span className="font-label-fine text-[7px] md:text-[9px] uppercase tracking-widest text-primary/50">
                          {isMultiBoard ? slotLabel[0] : slotLabel}
                        </span>
                      </div>
                    );
                  }

                  const dealtCard = boardCards[idx];
                  const rabbitOffset = idx - boardCards.length;
                  const rabbitCard = !dealtCard && rabbitOffset >= 0 ? rCards[rabbitOffset] : undefined;
                  const slotCard = dealtCard ?? rabbitCard;
                  const isHighlighted = Boolean(
                    dealtCard &&
                      activeStage &&
                      (activeStage.board_index === null || activeStage.board_index === bi) &&
                      highlightCodes.has(dealtCard.code)
                  );
                  const isElevatorDropping = Boolean(
                    bi === 0 &&
                      hand.elevator_info?.pending &&
                      hand.elevator_info.dropped_idx === idx
                  );
                  const isDeadGbuCard = Boolean(
                    dealtCard &&
                      gbuBadRank !== null &&
                      !dealtCard.is_joker &&
                      dealtCard.rank === gbuBadRank
                  );
                  const flipDelay =
                    slotCard && batchSize > 1 ? Math.max(0, idx - prevCount) * 0.11 : 0;

                  return (
                    <div
                      key={`slot-${hand.hand_number}-b${bi}-${idx}`}
                      className={`relative rounded transition-all ${
                        isElevatorDropping ? 'ring-2 ring-amber-400 animate-pulse opacity-75' : ''
                      } ${isDeadGbuCard ? 'opacity-35 grayscale' : ''}`}
                    >
                      <CommunityCardSlot
                        card={slotCard}
                        slotLabel={slotLabel}
                        compactTag={isMultiBoard}
                        size={isMultiBoard ? 'sm' : 'md'}
                        dimsClass={slotDimsClass}
                        flipDelay={flipDelay}
                        highlighted={isHighlighted}
                        isRabbit={Boolean(rabbitCard)}
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Elevator Swap History Pills */}
      {hand?.elevator_info && hand.elevator_info.history.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-1 mt-0.5">
          {hand.elevator_info.history.map((h, i) => (
            <span
              key={`elev-h-${i}`}
              className="px-1.5 py-0.5 rounded bg-surface-container-lowest/85 border border-outline-variant/30 font-label-fine text-[8px] text-on-surface-variant"
            >
              {h.street[0].toUpperCase()}: -{h.dropped.code} {'->'} {h.replacement.code}
            </span>
          ))}
        </div>
      )}

      {/* Haunted Hold'em Shared Folded Board */}
      {hand?.haunted_cards && hand.haunted_cards.length > 0 && (
        <div className="flex flex-col items-center gap-1 mt-1 px-2.5 py-1.5 rounded-xl bg-surface-container-lowest/75 border border-purple-400/35">
          <span className="font-label-fine text-[8px] md:text-[9px] uppercase tracking-wider text-purple-300 font-bold">
            Haunted Board ({hand.haunted_cards.length} Cards)
          </span>
          <div className="flex flex-wrap items-center justify-center gap-1 max-w-[340px] md:max-w-[520px]">
            {hand.haunted_cards.map((entry, idx) => (
              <div key={`haunt-${hand.hand_number}-${idx}-${entry.card.code}`} className="flex flex-col items-center">
                <PlayingCard
                  card={entry.card}
                  size="sm"
                  highlighted={highlightCodes.has(entry.card.code)}
                  className="!w-6 !h-9 md:!w-7 md:!h-10"
                />
                <span className="font-label-fine text-[7px] text-purple-300/80 max-w-[28px] truncate">
                  {entry.owner_name}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
