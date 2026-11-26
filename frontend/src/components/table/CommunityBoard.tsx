import { Card } from '../../store/types';
import { PlayingCard } from './PlayingCard';
import { PotDisplay } from './PotDisplay';
import { useGameStore } from '../../store/useGameStore';

const SLOT_LABELS = ['FLOP', 'FLOP', 'FLOP', 'TURN', 'RIVER'];

export function CommunityBoard() {
  const room = useGameStore((s) => s.room);
  const hand = room?.hand;

  const communityCards: Card[] = hand?.community_cards ?? [];
  const rabbitCards: Card[] = hand?.rabbit_revealed_cards ?? [];
  const potTotal = hand?.pot_total ?? 0;
  const sidePots = hand?.side_pots ?? [];
  const hideCommunitySlots =
    (hand?.mode ?? room?.game_mode) === 'five_card_draw' &&
    communityCards.length === 0 &&
    rabbitCards.length === 0;

  return (
    <div className="relative z-10 flex flex-col items-center gap-space-sm">
      <PotDisplay potTotal={potTotal} sidePots={sidePots} />

      {!hideCommunitySlots && (
        <div className="flex items-center gap-1 md:gap-space-sm mt-1 flex-wrap justify-center">
        {SLOT_LABELS.map((slotLabel, idx) => {
          const dealtCard = communityCards[idx];
          if (dealtCard) {
            return (
              <PlayingCard
                key={`${hand?.hand_number}-${dealtCard.code}`}
                card={dealtCard}
                size="md"
                index={idx}
                flipOnMount
              />
            );
          }

          const rabbitOffset = idx - communityCards.length;
          const rabbitCard = rabbitOffset >= 0 ? rabbitCards[rabbitOffset] : undefined;
          if (rabbitCard) {
            return (
              <PlayingCard
                key={`rabbit-${rabbitCard.code}`}
                card={rabbitCard}
                size="md"
                index={rabbitOffset}
                flipOnMount
                badge="Rabbit"
                className="ring-2 ring-primary/80"
              />
            );
          }

          return (
            <div
              key={`slot-${idx}`}
              className="w-10 h-14 md:w-14 md:h-20 rounded bg-surface-container-lowest/40 border border-outline-variant/20 flex flex-col items-center justify-center shadow-inner"
            >
              <span className="font-label-fine text-[9px] uppercase tracking-widest text-primary/50">
                {slotLabel}
              </span>
            </div>
          );
        })}
        </div>
      )}
    </div>
  );
}

