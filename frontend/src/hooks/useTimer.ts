import { useEffect, useState } from 'react';
import { useGameStore } from '../store/useGameStore';

/** Smooth client-side countdown synced to server remaining_ms; freezes instantly when paused. */
export function useTimer(): {
  remainingMs: number;
  totalMs: number;
  progress: number;
  secondsLeft: number;
  isPaused: boolean;
} {
  const timerRemainingMs = useGameStore((s) => s.timerRemainingMs);
  const timerTotalMs = useGameStore((s) => s.timerTotalMs);
  const timerSyncedAt = useGameStore((s) => s.timerSyncedAt);
  const isPaused = useGameStore((s) => s.isPaused);
  const timerKind = useGameStore((s) => s.timerKind);

  const [displayMs, setDisplayMs] = useState(timerRemainingMs);

  useEffect(() => {
    if (!timerKind || timerTotalMs <= 0) {
      setDisplayMs(0);
      return;
    }

    if (isPaused) {
      setDisplayMs(timerRemainingMs);
      return;
    }

    const update = () => {
      const elapsed = Date.now() - timerSyncedAt;
      setDisplayMs(Math.max(0, timerRemainingMs - elapsed));
    };

    update();
    const id = window.setInterval(update, 100);
    return () => window.clearInterval(id);
  }, [timerKind, timerRemainingMs, timerTotalMs, timerSyncedAt, isPaused]);

  const progress = timerTotalMs > 0 ? Math.min(1, Math.max(0, displayMs / timerTotalMs)) : 0;
  return {
    remainingMs: displayMs,
    totalMs: timerTotalMs,
    progress,
    secondsLeft: Math.ceil(displayMs / 1000),
    isPaused,
  };
}

