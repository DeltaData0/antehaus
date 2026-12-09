import { useCallback, useEffect, useRef } from 'react';
import { useGameStore } from '../store/useGameStore';
import { wsClient } from '../ws/client';
import { useTimer } from './useTimer';

/** Synthesizes subtle luxury Web Audio cues for card deal, chip bet, turn prompt, and low-time ticks. */
export function useSound() {
  const muted = useGameStore((s) => s.muted);
  const session = useGameStore((s) => s.session);
  const timerTargetPlayerId = useGameStore((s) => s.timerTargetPlayerId);
  const timerKind = useGameStore((s) => s.timerKind);
  const { secondsLeft, isPaused } = useTimer();
  const ctxRef = useRef<AudioContext | null>(null);
  const lastTickSecRef = useRef<number | null>(null);

  const playTone = useCallback(
    (freq: number, duration: number, type: OscillatorType = 'sine', gainPeak = 0.04) => {
      if (muted) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!ctxRef.current) ctxRef.current = new AudioCtx();
        const ctx = ctxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.0001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(gainPeak, ctx.currentTime + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + duration);
      } catch {
        // ignore audio context restrictions
      }
    },
    [muted]
  );

  useEffect(() => {
    wsClient.registerSoundHooks({
      onDeal: () => playTone(320, 0.08, 'triangle', 0.03),
      onChip: () => playTone(920, 0.06, 'sine', 0.035),
      onTurn: () => playTone(587.33, 0.14, 'sine', 0.045),
    });
  }, [playTone]);

  useEffect(() => {
    const isMyTimedTurn = Boolean(
      session &&
        timerTargetPlayerId === session.playerId &&
        (timerKind === 'turn' || timerKind === 'blackjack_hit' || timerKind === 'mode_select')
    );
    if (!isMyTimedTurn || isPaused || secondsLeft <= 0 || secondsLeft > 5) {
      lastTickSecRef.current = null;
      return;
    }
    if (lastTickSecRef.current !== secondsLeft) {
      lastTickSecRef.current = secondsLeft;
      playTone(secondsLeft <= 2 ? 1046.5 : 880, 0.055, 'triangle', 0.032);
    }
  }, [session, timerTargetPlayerId, timerKind, isPaused, secondsLeft, playTone]);
}

