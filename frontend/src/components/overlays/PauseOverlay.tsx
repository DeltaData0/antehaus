import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { MaterialIcon } from '../shared/MaterialIcon';
import { overlayFadeVariants } from '../../animations/presets';

export function PauseOverlay() {
  const room = useGameStore((s) => s.room);
  const timerRemainingMs = useGameStore((s) => s.timerRemainingMs);
  const timerKind = useGameStore((s) => s.timerKind);

  const isPaused = room?.status === 'paused';

  return (
    <AnimatePresence>
      {isPaused && (
        <motion.div
          variants={overlayFadeVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          className="fixed inset-0 top-12 z-30 pointer-events-none bg-surface-container-lowest/45 backdrop-blur-[2px] flex items-center justify-center"
        >
          <div className="bg-surface-container-lowest/95 border border-primary/50 rounded-2xl px-8 py-5 shadow-[0_20px_60px_rgba(0,0,0,0.9)] flex flex-col items-center text-center gap-1.5">
            <div className="flex items-center gap-2 text-primary">
              <MaterialIcon name="pause_circle" className="text-3xl" />
              <span className="font-headline-md text-2xl tracking-widest uppercase">
                Table Paused
              </span>
            </div>
            <p className="font-body-md text-xs text-on-surface-variant">
              All actions locked • Clock frozen at{' '}
              <span className="text-primary font-bold">
                {(timerRemainingMs / 1000).toFixed(1)}s
              </span>
              {timerKind ? ` (${timerKind.replace('_', ' ')})` : ''}
            </p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

