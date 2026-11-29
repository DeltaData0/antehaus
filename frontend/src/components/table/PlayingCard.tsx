import { motion } from 'motion/react';
import { Card } from '../../store/types';
import { cardDealVariants, cardFlipVariants } from '../../animations/presets';

const ASSET_RANK: Record<number, string> = {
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

function getCardImageSrc(card: Card): string {
  if (card.is_joker || card.suit === 'j' || card.rank === 15) {
    return '/cards/JOKER.png';
  }
  const rank = ASSET_RANK[card.rank] ?? String(card.rank);
  const suit = card.suit.toUpperCase();
  return `/cards/${rank}${suit}.png`;
}

let deckPreloaded = false;
const preloadedDeckCache: HTMLImageElement[] = [];

/** Preload all 54 card PNGs on app boot so dealt/revealed cards appear instantly without pop-in. */
export function preloadDeckAssets(): void {
  if (deckPreloaded || typeof Image === 'undefined') return;
  deckPreloaded = true;
  const srcs = ['/cards/BACK.png', '/cards/JOKER.png'];
  for (const suit of ['S', 'H', 'D', 'C']) {
    for (const rank of Object.values(ASSET_RANK)) {
      srcs.push(`/cards/${rank}${suit}.png`);
    }
  }
  for (const src of srcs) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    preloadedDeckCache.push(img);
  }
}

interface PlayingCardProps {
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  index?: number;
  flipOnMount?: boolean;
  selected?: boolean;
  highlighted?: boolean;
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
  highlighted = false,
  badge,
  onClick,
  className = '',
}: PlayingCardProps) {
  const isJoker = Boolean(card.is_joker || card.suit === 'j' || card.rank === 15);
  const src = getCardImageSrc(card);

  // Exact 25:36 (500x720) aspect ratio prevents subpixel vertical centering blur
  const dims =
    size === 'sm'
      ? 'w-8 md:w-11 aspect-[25/36]'
      : size === 'lg'
        ? 'w-[54px] md:w-[70px] aspect-[25/36]'
        : 'w-10 md:w-14 aspect-[25/36]';

  return (
    <motion.div
      custom={index}
      variants={flipOnMount ? cardFlipVariants : cardDealVariants}
      initial="initial"
      animate={
        highlighted
          ? { opacity: 1, y: -6, scale: 1.05, rotate: 0, rotateY: 0 }
          : 'animate'
      }
      whileHover={onClick ? { y: -6 } : undefined}
      onClick={onClick}
      style={flipOnMount ? { perspective: 800 } : undefined}
      className={`relative rounded-[5px] select-none flex items-center justify-center transition-all ${dims} ${
        highlighted
          ? 'ring-[3px] ring-primary shadow-[0_0_24px_rgba(242,202,80,0.95)] z-20'
          : size === 'lg'
            ? 'shadow-[0_10px_22px_rgba(0,0,0,0.75)]'
            : 'shadow-[0_5px_12px_rgba(0,0,0,0.65)]'
      } ${selected ? 'ring-2 ring-primary -translate-y-2' : ''} ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
  <img
    src={src}
    alt={isJoker ? 'Joker' : card.code}
    draggable={false}
    loading="eager"
    decoding="sync"
    style={{ imageRendering: '-webkit-optimize-contrast' }}
    className="w-full h-full object-cover pointer-events-none select-none rounded-[5px]"
  />

{
  badge && (
    <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-primary text-on-primary font-label-fine text-[8px] px-1.5 py-0.5 rounded-full uppercase tracking-wider font-bold shadow">
      {badge}
    </span>
  )
}
    </motion.div >
  );
}

export function CardBack({ count = 2 }: { count?: number }) {
  return (
    <div className={`flex ${count > 3 ? '-space-x-2.5 md:-space-x-2' : '-space-x-2'} ml-auto flex-shrink-0`}>
      {Array.from({ length: count }).map((_, idx) => (
        <img
          key={idx}
          src="/cards/BACK.png"
          alt="Card back"
          draggable={false}
          loading="eager"
          decoding="sync"
          style={{ imageRendering: '-webkit-optimize-contrast' }}
          className="w-4 md:w-[18px] aspect-[25/36] object-cover shadow-sm flex-shrink-0 select-none rounded-[2px]"
        />
      ))}
    </div>
  );
}
