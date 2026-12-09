import { useEffect } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';

import { TableTensionLevel } from '../../hooks/useTableTension';

interface CursorBackgroundGlowProps {
  className?: string;
  tension?: TableTensionLevel;
}

const TENSION_GRADIENTS: Record<TableTensionLevel, { ember: string; gold: string }> = {
  calm: {
    ember:
      'radial-gradient(circle, rgba(217, 95, 38, 0.14) 0%, rgba(166, 52, 22, 0.06) 44%, transparent 74%)',
    gold:
      'radial-gradient(circle, rgba(242, 202, 80, 0.15) 0%, rgba(212, 175, 55, 0.06) 40%, transparent 72%)',
  },
  warm: {
    ember:
      'radial-gradient(circle, rgba(217, 95, 38, 0.19) 0%, rgba(166, 52, 22, 0.08) 46%, transparent 74%)',
    gold:
      'radial-gradient(circle, rgba(242, 202, 80, 0.19) 0%, rgba(212, 175, 55, 0.08) 42%, transparent 72%)',
  },
  intense: {
    ember:
      'radial-gradient(circle, rgba(224, 98, 34, 0.24) 0%, rgba(176, 52, 18, 0.11) 48%, transparent 76%)',
    gold:
      'radial-gradient(circle, rgba(242, 202, 80, 0.23) 0%, rgba(212, 175, 55, 0.10) 44%, transparent 74%)',
  },
};

/**
 * Global GPU-composited golden & ember ambient glow that tracks desktop mouse movement
 * across dark salon backgrounds without triggering React re-renders.
 */
export function CursorBackgroundGlow({
  className = 'z-[1]',
  tension = 'calm',
}: CursorBackgroundGlowProps) {
  const initialX = typeof window !== 'undefined' ? window.innerWidth / 2 : 640;
  const initialY = typeof window !== 'undefined' ? window.innerHeight / 2 : 360;

  const pointerX = useMotionValue(initialX);
  const pointerY = useMotionValue(initialY);
  const targetAuraOpacity = useMotionValue(0);

  const goldX = useSpring(pointerX, { stiffness: 190, damping: 28, mass: 0.5 });
  const goldY = useSpring(pointerY, { stiffness: 190, damping: 28, mass: 0.5 });
  const emberX = useSpring(pointerX, { stiffness: 110, damping: 30, mass: 0.9 });
  const emberY = useSpring(pointerY, { stiffness: 110, damping: 30, mass: 0.9 });
  const auraOpacity = useSpring(targetAuraOpacity, { stiffness: 120, damping: 24 });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const resetPointer = () => {
      targetAuraOpacity.set(0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointerX.set(e.clientX);
      pointerY.set(e.clientY);
      targetAuraOpacity.set(1);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', resetPointer);
    window.addEventListener('blur', resetPointer);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', resetPointer);
      window.removeEventListener('blur', resetPointer);
    };
  }, [pointerX, pointerY, targetAuraOpacity]);

  return (
    <div
      className={`fixed inset-0 pointer-events-none overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <motion.div
        style={{ x: emberX, y: emberY, opacity: auraOpacity }}
        className="fixed top-0 left-0 will-change-transform"
      >
        <div
          className="w-[560px] h-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-all duration-700"
          style={{
            background: TENSION_GRADIENTS[tension].ember,
          }}
        />
      </motion.div>
      <motion.div
        style={{ x: goldX, y: goldY, opacity: auraOpacity }}
        className="fixed top-0 left-0 will-change-transform"
      >
        <div
          className="w-[420px] h-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-all duration-700"
          style={{
            background: TENSION_GRADIENTS[tension].gold,
          }}
        />
      </motion.div>
    </div>
  );
}
