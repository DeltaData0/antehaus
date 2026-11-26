import { motion } from 'motion/react';
import { Card } from '../../store/types';
import { cardDealVariants, cardFlipVariants } from '../../animations/presets';

const RANK_LABELS: Record<number, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

const SUIT_GLYPHS: Record<string, string> = {
  s: '♠',
  h: '♥',
  d: '♦',
  c: '♣',
};

interface PlayingCardProps {
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  index?: number;
  flipOnMount?: boolean;
  selected?: boolean;
  badge?: string;
  onClick?: () => void;
  className?: string;
}

export function PlayingCard({
  card,
  size = 'md',
  index = 0,
  flipOnMount = false,
  selected = false,
  badge,
  onClick,
  className = '',
}: PlayingCardProps) {
  const isJoker = Boolean(card.is_joker || card.suit === 'j' || card.rank === 15);
  const isRed = card.suit === 'h' || card.suit === 'd';
  const rankText = isJoker ? 'JK' : (RANK_LABELS[card.rank] ?? String(card.rank));
  const suitGlyph = isJoker ? '★' : (SUIT_GLYPHS[card.suit] ?? '♠');

  const dims =
    size === 'sm'
      ? 'w-8 h-12 md:w-11 md:h-16 p-0.5 md:p-1'
      : size === 'lg'
        ? 'w-12 h-[72px] md:w-16 md:h-24 p-1.5 md:p-2'
        : 'w-10 h-14 md:w-14 md:h-20 p-1 md:p-1.5';

  const cornerText = size === 'sm' ? 'text-[10px] md:text-xs' : size === 'lg' ? 'text-sm md:text-base' : 'text-xs md:text-sm';
  const centerText = size === 'sm' ? 'text-base md:text-lg' : size === 'lg' ? 'text-xl md:text-2xl' : 'text-lg md:text-xl';

  return (
    <motion.div
      custom={index}
      variants={flipOnMount ? cardFlipVariants : cardDealVariants}
      initial="initial"
      animate="animate"
      whileHover={onClick ? { y: -6 } : undefined}
      onClick={onClick}
      style={{ perspective: 800 }}
      className={`relative rounded flex flex-col justify-between select-none ${dims} ${
        isJoker
          ? 'bg-gradient-to-br from-[#FFF8E7] via-[#F9E7B2] to-[#E9C46A] text-[#9B1C1C] ring-1 ring-[#D4AF37]'
          : `bg-[#F8F9FA] ${isRed ? 'text-[#C92A2A]' : 'text-[#111319]'}`
      } ${
        size === 'lg'
          ? 'shadow-[0_12px_24px_rgba(0,0,0,0.7)]'
          : 'shadow-[0_6px_14px_rgba(0,0,0,0.6)]'
      } ${selected ? 'ring-2 ring-primary -translate-y-2' : ''} ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      <div className="leading-none text-left">
        <div className={`font-label-action font-bold ${cornerText}`}>{rankText}</div>
        <div className="text-[11px] -mt-0.5">{suitGlyph}</div>
      </div>

      <div className={`text-center font-display-hero leading-none ${centerText}`}>{suitGlyph}</div>

      <div className="leading-none text-right rotate-180">
        <div className={`font-label-action font-bold ${cornerText}`}>{rankText}</div>
        <div className="text-[11px] -mt-0.5">{suitGlyph}</div>
      </div>

      {badge && (
        <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-primary text-on-primary font-label-fine text-[8px] px-1.5 py-0.5 rounded-full uppercase tracking-wider font-bold shadow">
          {badge}
        </span>
      )}
    </motion.div>
  );
}

export function CardBack({ count = 2 }: { count?: number }) {
  return (
    <div className={`flex ${count > 3 ? '-space-x-2.5 md:-space-x-2' : '-space-x-2'} ml-auto flex-shrink-0`}>
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="w-3.5 h-5 md:w-4 md:h-6 rounded-[2px] bg-surface-container-highest border border-outline-variant/40 shadow-sm flex items-center justify-center flex-shrink-0"
        >
          <div className="w-1.5 h-2.5 md:w-2 md:h-3 rounded-[1px] border border-primary/25" />
        </div>
      ))}
    </div>
  );
}

