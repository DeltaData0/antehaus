import { Card } from '../../store/types';
import { PlayingCard } from './PlayingCard';
import { PotDisplay } from './PotDisplay';
import { useGameStore } from '../../store/useGameStore';

const SLOT_LABELS = ['FLOP', 'FLOP', 'FLOP', 'TURN', 'RIVER'];

export function CommunityBoard() {
  const room = useGameStore((s) => s.room);
  const hand = room?.hand;

  const activeMode = hand?.mode ?? room?.game_mode;
  const communityCards: Card[] = hand?.community_cards ?? [];
  const rabbitCards: Card[] = hand?.rabbit_revealed_cards ?? [];
  const potTotal = hand?.pot_total ?? 0;
  const sidePots = hand?.side_pots ?? [];

  const hideCommunitySlots =
    activeMode === 'five_card_draw' && communityCards.length === 0 && rabbitCards.length === 0;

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

  const isMultiBoard = boards.length > 1;
  const cardSizeClass =
    boards.length >= 3
      ? '!w-7 md:!w-10'
      : boards.length === 2
        ? '!w-8 md:!w-12'
        : '';

  return (
    <div className="relative z-10 flex flex-col items-center gap-1 md:gap-space-sm">
      <PotDisplay potTotal={potTotal} sidePots={sidePots} />

      {!hideCommunitySlots && (
        <div className="flex flex-col items-center gap-1 md:gap-1.5 mt-0.5">
          {boards.map((boardCards, bi) => {
            const rCards = rabbitBoards[bi] ?? [];
            return (
              <div key={`board-${bi}`} className="flex items-center gap-1 md:gap-1.5 justify-center">
                {isMultiBoard && (
                  <span className="font-label-fine text-[8px] md:text-[9px] uppercase font-bold text-primary/75 bg-surface-container-lowest/70 px-1.5 py-0.5 rounded border border-primary/25">
                    B{bi + 1}
                  </span>
                )}
                {SLOT_LABELS.map((slotLabel, idx) => {
                  const dealtCard = boardCards[idx];
                  if (dealtCard) {
                    return (
                      <PlayingCard
                        key={`${hand?.hand_number}-b${bi}-${dealtCard.code}`}
                        card={dealtCard}
                        size={isMultiBoard ? 'sm' : 'md'}
                        index={idx}
                        flipOnMount
                        className={cardSizeClass}
                      />
                    );
                  }

                  const rabbitOffset = idx - boardCards.length;
                  const rabbitCard = rabbitOffset >= 0 ? rCards[rabbitOffset] : undefined;
                  if (rabbitCard) {
                    return (
                      <PlayingCard
                        key={`rabbit-b${bi}-${rabbitCard.code}`}
                        card={rabbitCard}
                        size={isMultiBoard ? 'sm' : 'md'}
                        index={rabbitOffset}
                        flipOnMount
                        badge="Rabbit"
                        className={`ring-2 ring-primary/80 ${cardSizeClass}`}
                      />
                    );
                  }

                  return (
                    <div
                      key={`slot-b${bi}-${idx}`}
                      className={`${
                        boards.length >= 3
                          ? 'w-7 md:w-10 aspect-[25/36]'
                          : boards.length === 2
                            ? 'w-8 md:w-12 aspect-[25/36]'
                            : 'w-10 md:w-14 aspect-[25/36]'
                      } rounded bg-surface-container-lowest/40 border border-outline-variant/20 flex flex-col items-center justify-center shadow-inner`}
                    >
                      <span className="font-label-fine text-[7px] md:text-[9px] uppercase tracking-widest text-primary/50">
                        {isMultiBoard ? slotLabel[0] : slotLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
