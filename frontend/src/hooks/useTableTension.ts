import { useGameStore } from '../store/useGameStore';

export type TableTensionLevel = 'calm' | 'warm' | 'intense';

/**
 * Derives live table atmosphere intensity from pot size (in Big Blinds),
 * All-In involvement, and high-drama reveal phases.
 */
export function useTableTension(): TableTensionLevel {
  const room = useGameStore((s) => s.room);
  const hand = room?.hand;
  if (!room || !hand) return 'calm';

  const bb = Math.max(1, room.settings.big_blind || 20);
  const potBB = (hand.pot_total ?? 0) / bb;
  const hasAllIn = room.players.some((p) => p.status === 'all_in');
  const isDramaticPhase =
    hand.phase === 'reveal' ||
    hand.phase === 'roulette_reveal' ||
    hand.phase === 'showdown';

  if (potBB >= 20 || hasAllIn || isDramaticPhase) {
    return 'intense';
  }
  if (potBB >= 8 || hand.kill_rank != null || hand.phase === 'river') {
    return 'warm';
  }
  return 'calm';
}
