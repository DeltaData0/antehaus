import { useCallback, useEffect, useRef } from 'react';
import { useGameStore } from '../store/useGameStore';
import { wsClient } from '../ws/client';

/** Synthesizes subtle luxury Web Audio cues for card deal, chip bet, and turn prompt. */
export function useSound() {
  const muted = useGameStore((s) => s.muted);
  const ctxRef = useRef<AudioContext | null>(null);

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
}

