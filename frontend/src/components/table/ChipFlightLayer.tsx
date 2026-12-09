import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { ChipFlightItem, useGameStore } from '../../store/useGameStore';

interface ResolvedFlight {
  id: string;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  amount: number;
  chipCount: number;
}

function resolveAnchorCenter(id: string): { x: number; y: number } | null {
  const selector = id === 'pot' ? '[data-pot-anchor="center"]' : `[data-seat-anchor="${id}"]`;
  const el = document.querySelector(selector);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;
  return {
    x: rect.left + rect.width / 2,
    y: rect.top + rect.height / 2,
  };
}

function SingleFlight({ flight }: { flight: ResolvedFlight }) {
  const removeChipFlight = useGameStore((s) => s.removeChipFlight);

  return (
    <>
      {Array.from({ length: flight.chipCount }).map((_, idx) => (
        <motion.div
          key={`${flight.id}-${idx}`}
          initial={{
            x: flight.startX - 8 + idx * 2,
            y: flight.startY - 8 - idx * 2,
            scale: 0.9,
            opacity: 0.95,
          }}
          animate={{
            x: flight.endX - 8,
            y: flight.endY - 8,
            scale: [0.95, 1.12, 0.8],
            opacity: [0.95, 1, 0],
          }}
          transition={{
            duration: 0.56,
            delay: idx * 0.05,
            ease: [0.22, 1, 0.36, 1],
          }}
          onAnimationComplete={idx === flight.chipCount - 1 ? () => removeChipFlight(flight.id) : undefined}
          className="fixed top-0 left-0 w-4 h-4 rounded-full bg-gradient-to-br from-primary to-primary-container border border-primary-fixed shadow-[0_0_12px_rgba(242,202,80,0.8)] flex items-center justify-center"
        >
          <span className="w-2 h-2 rounded-full border border-on-primary/50" />
        </motion.div>
      ))}
    </>
  );
}

/** Fixed pointer-events-none overlay animating gold chips between Seat Pods and the Center Pot. */
export function ChipFlightLayer() {
  const chipFlights = useGameStore((s) => s.chipFlights);
  const removeChipFlight = useGameStore((s) => s.removeChipFlight);
  const [resolved, setResolved] = useState<ResolvedFlight[]>([]);

  useEffect(() => {
    if (chipFlights.length === 0) {
      setResolved([]);
      return;
    }

    const nextResolved: ResolvedFlight[] = [];
    for (const item of chipFlights) {
      const fromPt = resolveAnchorCenter(item.fromId);
      const toPt = resolveAnchorCenter(item.toId);
      if (!fromPt || !toPt) {
        removeChipFlight(item.id);
        continue;
      }
      const chipCount = item.amount >= 500 ? 3 : item.amount >= 100 ? 2 : 1;
      nextResolved.push({
        id: item.id,
        startX: fromPt.x,
        startY: fromPt.y,
        endX: toPt.x,
        endY: toPt.y,
        amount: item.amount,
        chipCount,
      });
    }
    setResolved(nextResolved);
  }, [chipFlights, removeChipFlight]);

  if (resolved.length === 0) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {resolved.map((flight) => (
        <SingleFlight key={flight.id} flight={flight} />
      ))}
    </div>
  );
}
