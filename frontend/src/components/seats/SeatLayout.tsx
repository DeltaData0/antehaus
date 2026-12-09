import { useGameStore } from '../../store/useGameStore';
import { useMobile } from '../../hooks/useMobile';
import { SeatPod } from './SeatPod';
import { MaterialIcon } from '../shared/MaterialIcon';

/**
 * Desktop: Clockwise visual slots around horizontal oval.
 * Mobile: Rearranged around vertical table (portrait).
 * Slot 0 = HeroZone (bottom-center), not in this map.
 */
const DESKTOP_SLOTS: Record<number, string> = {
  1: 'absolute -bottom-5 left-[18%] z-20',
  2: 'absolute top-1/2 -left-6 -translate-y-1/2 z-20',
  3: 'absolute -top-6 left-[18%] z-20',
  4: 'absolute -top-8 left-1/2 -translate-x-1/2 z-30',
  5: 'absolute -top-6 right-[18%] z-20',
  6: 'absolute top-1/2 -right-6 -translate-y-1/2 z-20',
  7: 'absolute -bottom-5 right-[18%] z-20',
};

const MOBILE_SLOTS: Record<number, string> = {
  1: 'absolute -bottom-6 left-[2%] z-20',
  2: 'absolute top-[62%] -left-4 -translate-y-1/2 z-20',
  3: 'absolute top-[25%] -left-4 -translate-y-1/2 z-20',
  4: 'absolute -top-6 left-1/2 -translate-x-1/2 z-30',
  5: 'absolute top-[25%] -right-4 -translate-y-1/2 z-20',
  6: 'absolute top-[62%] -right-4 -translate-y-1/2 z-20',
  7: 'absolute -bottom-6 right-[2%] z-20',
};

/** Symmetric clockwise slot layouts by opponent count around Hero (bottom-center). */
const OPPONENT_SLOT_MAPS: Record<number, number[]> = {
  1: [4],
  2: [3, 5],
  3: [2, 4, 6],
  4: [2, 3, 5, 6],
  5: [2, 3, 4, 5, 6],
  6: [1, 2, 3, 5, 6, 7],
  7: [1, 2, 3, 4, 5, 6, 7],
};

export function SeatLayout() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const pushToast = useGameStore((s) => s.pushToast);

  if (!room) return null;

  const myPlayer = room.players.find((p) => p.player_id === session?.playerId);
  const heroSeatIndex = myPlayer?.seat_index ?? 0;

  // Order opponents strictly clockwise from Hero so turn/dealer progression stays true,
  // then spread them onto balanced symmetric slots across opposite sides of the table.
  const opponents = room.players
    .filter((p) => p.seat_index !== null && p.player_id !== myPlayer?.player_id)
    .map((p) => ({
      player: p,
      clockwiseOffset: ((p.seat_index! - heroSeatIndex + 8) % 8) || 8,
    }))
    .sort((a, b) => a.clockwiseOffset - b.clockwiseOffset);

  const byVisualSlot = new Map<number, (typeof room.players)[number]>();
  const targetSlots = OPPONENT_SLOT_MAPS[Math.min(7, opponents.length)] ?? [1, 2, 3, 4, 5, 6, 7];
  opponents.forEach(({ player }, idx) => {
    const slot = targetSlots[idx];
    if (slot !== undefined) {
      byVisualSlot.set(slot, player);
    }
  });

  const isMobile = useMobile();
  const VISUAL_SLOTS = isMobile ? MOBILE_SLOTS : DESKTOP_SLOTS;

  const activeTurnId = room.hand?.active_player_id ?? null;
  const winnerIds = new Set(room.hand?.showdown_result?.winners ?? []);
  const revealedHands = room.hand?.showdown_result?.revealed_hands ?? {};

  const copyInvite = () => {
    const inviteUrl = `${window.location.origin}/?room=${room.room_id}`;
    navigator.clipboard?.writeText(inviteUrl).catch(() => { });
    pushToast(`Invite link copied for ${room.room_id}`, 'gold');
  };

  return (
    <>
      {[1, 2, 3, 4, 5, 6, 7].map((slot) => {
        const player = byVisualSlot.get(slot);
        const posClass = VISUAL_SLOTS[slot];

        if (!player) {
          const isCircle = slot === 2 || slot === 6;
          return (
            <div key={`empty-${slot}`} className={posClass}>
              {isCircle ? (
                <button
                  type="button"
                  onClick={copyInvite}
                  className="group flex flex-col items-center justify-center w-14 h-14 md:w-24 md:h-24 rounded-full bg-surface-container-lowest/60 hover:bg-surface-container-low border border-outline-variant/20 transition-all"
                >
                  <MaterialIcon
                    name="person_add"
                    className="text-outline group-hover:text-primary transition-colors text-lg md:text-2xl"
                  />
                  <span className="font-label-fine text-[8px] md:text-[9px] uppercase tracking-wider text-outline group-hover:text-primary transition-colors mt-0.5">
                    Invite
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={copyInvite}
                  className="group flex items-center gap-1 md:gap-1.5 bg-surface-container-lowest/70 hover:bg-surface-container-low px-1.5 md:px-space-sm py-1 md:py-1.5 rounded-lg border border-outline-variant/20 transition-all"
                >
                  <MaterialIcon
                    name="add_circle"
                    className="text-outline group-hover:text-primary text-[14px] md:text-[18px]"
                  />
                  <span className="font-label-fine text-[8px] md:text-[10px] uppercase tracking-wider text-outline group-hover:text-primary">
                    Seat
                  </span>
                </button>
              )}
            </div>
          );
        }

        return (
          <div key={player.player_id} className={posClass}>
            <SeatPod
              player={player}
              isActiveTurn={activeTurnId === player.player_id}
              isDealer={room.dealer_seat === player.seat_index}
              isWinner={winnerIds.has(player.player_id)}
              revealedCards={revealedHands[player.player_id]}
            />
          </div>
        );
      })}
    </>
  );
}

