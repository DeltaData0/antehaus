import { motion, AnimatePresence } from 'motion/react';
import { SidePot } from '../../store/types';
import { useTableTension } from '../../hooks/useTableTension';

interface PotDisplayProps {
  potTotal: number;
  sidePots: SidePot[];
  compact?: boolean;
}

export function PotDisplay({ potTotal, sidePots, compact = false }: PotDisplayProps) {
  const tension = useTableTension();

  return (
    <div className={`relative flex ${compact ? 'flex-row flex-wrap justify-center' : 'flex-col'} items-center gap-1`}>
      {tension !== 'calm' && (
        <div
          aria-hidden="true"
          className={`absolute -inset-3 rounded-full pointer-events-none blur-md transition-opacity duration-700 ${
            tension === 'intense' ? 'opacity-100 animate-pulse' : 'opacity-70'
          }`}
          style={{
            background:
              tension === 'intense'
                ? 'radial-gradient(circle, rgba(242,202,80,0.34) 0%, rgba(217,95,38,0.18) 50%, transparent 75%)'
                : 'radial-gradient(circle, rgba(242,202,80,0.22) 0%, transparent 72%)',
          }}
        />
      )}
      <motion.div
        key={potTotal}
        data-pot-anchor="center"
        initial={{ scale: 0.94 }}
        animate={{ scale: 1 }}
        className={`relative flex items-center gap-space-xs bg-surface-container-lowest/90 ${
          compact ? 'px-2.5 py-0.5 text-xs' : 'px-space-md py-1'
        } rounded-full transition-all duration-500 border ${
          tension === 'intense'
            ? 'border-primary/70 shadow-[0_4px_22px_rgba(242,202,80,0.32)]'
            : tension === 'warm'
              ? 'border-primary/45 shadow-[0_4px_18px_rgba(242,202,80,0.18)]'
              : 'border-outline-variant/30 shadow-[0_4px_16px_rgba(0,0,0,0.6)]'
        }`}
      >
        <div className="flex -space-x-1.5 items-center">
          <span className="w-3.5 h-3.5 rounded-full bg-primary flex items-center justify-center text-[7px] font-bold text-on-primary shadow-sm">
            ♠
          </span>
          <span className="w-3.5 h-3.5 rounded-full bg-primary-container flex items-center justify-center text-[7px] font-bold text-on-primary-container shadow-sm">
            ♦
          </span>
          <span className="w-3.5 h-3.5 rounded-full bg-secondary flex items-center justify-center text-[7px] font-bold text-on-secondary shadow-sm">
            ♣
          </span>
        </div>
        <span className="font-label-fine text-label-fine uppercase text-primary/80 tracking-widest pl-1">
          POT
        </span>
        <span className="font-pot-display text-stack-counter text-primary tracking-tight font-bold">
          {potTotal.toLocaleString()}
        </span>
      </motion.div>

      <AnimatePresence>
        {sidePots.length > 1 && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex items-center gap-1.5 flex-wrap justify-center"
          >
            {sidePots.slice(1).map((sp, i) => (
              <div
                key={i}
                className="bg-surface-container-lowest/75 px-space-sm py-0.5 rounded-full border border-outline-variant/20"
              >
                <span className="font-label-fine text-[9px] uppercase tracking-wider text-on-surface-variant">
                  Side Pot {i + 1}:{' '}
                  <strong className="text-secondary font-stack-counter">
                    {sp.amount.toLocaleString()}
                  </strong>
                </span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

