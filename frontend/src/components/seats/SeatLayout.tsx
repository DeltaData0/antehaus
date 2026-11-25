import { useGameStore } from '../../store/useGameStore';
import { SeatPod } from './SeatPod';
import { MaterialIcon } from '../shared/MaterialIcon';

/** Clockwise visual slots starting at 1 (slot 0 is bottom-center HeroZone). */
const VISUAL_SLOTS: Record<number, string> = {
  1: 'absolute -bottom-5 left-[18%] z-20',
  2: 'absolute top-1/2 -left-6 -translate-y-1/2 z-20',
  3: 'absolute -top-6 left-[18%] z-20',
  4: 'absolute -top-8 left-1/2 -translate-x-1/2 z-30',
  5: 'absolute -top-6 right-[18%] z-20',
  6: 'absolute top-1/2 -right-6 -translate-y-1/2 z-20',
  7: 'absolute -bottom-5 right-[18%] z-20',
};

export function SeatLayout() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const pushToast = useGameStore((s) => s.pushToast);

  if (!room) return null;

  const myPlayer = room.players.find((p) => p.player_id === session?.playerId);
  // Guardrail #4: Rotate the 8 seats relative to Hero's server seat_index
  const heroSeatIndex = myPlayer?.seat_index ?? 0;

  const byVisualSlot = new Map<number, (typeof room.players)[number]>();
  for (const player of room.players) {
    if (player.seat_index === null) continue;
    const visualSlot = (player.seat_index - heroSeatIndex + 8) % 8;
    if (visualSlot !== 0) {
      byVisualSlot.set(visualSlot, player);
    }
  }

  const activeTurnId = room.hand?.active_player_id ?? null;
  const winnerIds = new Set(room.hand?.showdown_result?.winners ?? []);
  const revealedHands = room.hand?.showdown_result?.revealed_hands ?? {};

  const copyInvite = () => {
    const inviteUrl = `${window.location.origin}/?room=${room.room_id}`;
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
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
                  className="group flex flex-col items-center justify-center w-24 h-24 rounded-full bg-surface-container-lowest/60 hover:bg-surface-container-low border border-outline-variant/20 transition-all"
                >
                  <MaterialIcon
                    name="person_add"
                    className="text-outline group-hover:text-primary transition-colors text-2xl"
                  />
                  <span className="font-label-fine text-[9px] uppercase tracking-wider text-outline group-hover:text-primary transition-colors mt-0.5">
                    Invite
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={copyInvite}
                  className="group flex items-center gap-1.5 bg-surface-container-lowest/70 hover:bg-surface-container-low px-space-sm py-1.5 rounded-lg border border-outline-variant/20 transition-all"
                >
                  <MaterialIcon
                    name="add_circle"
                    className="text-outline group-hover:text-primary text-[18px]"
                  />
                  <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline group-hover:text-primary">
                    Empty Seat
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

