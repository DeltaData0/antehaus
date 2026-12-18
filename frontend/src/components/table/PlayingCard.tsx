import { useEffect, useState } from 'react';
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

const SUIT_META: Record<string, { symbol: string; colorClass: string }> = {
  s: { symbol: '♠', colorClass: 'text-[#1b1f24]' },
  h: { symbol: '♥', colorClass: 'text-[#b91c1c]' },
  d: { symbol: '♦', colorClass: 'text-[#15803d]' },
  c: { symbol: '♣', colorClass: 'text-[#a16207]' },
};

export function getCardImageSrc(card: Card): string {
  if (card.is_joker || card.suit === 'j' || card.rank === 15) {
    return '/cards/JOKER.png';
  }
  if (card.is_wild_ace || card.suit === 'w') {
    return '/cards/WILD_ACE.png';
  }
  const rank = ASSET_RANK[card.rank] ?? String(card.rank);
  const suit = card.suit.toUpperCase();
  return `/cards/${rank}${suit}.png`;
}

let deckPreloaded = false;
const cardBlobUrlCache = new Map<string, string>();
const inFlightCardLoads = new Map<string, Promise<string | null>>();

async function cacheSingleCardAsset(src: string): Promise<string | null> {
  const cached = cardBlobUrlCache.get(src);
  if (cached) return cached;
  const existing = inFlightCardLoads.get(src);
  if (existing) return existing;

  const task = (async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(attempt === 0 ? src : `${src}?retry=${attempt}`, {
          cache: 'force-cache',
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const blobUrl = URL.createObjectURL(blob);
        cardBlobUrlCache.set(src, blobUrl);
        return blobUrl;
      } catch {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
    return null;
  })().finally(() => {
    inFlightCardLoads.delete(src);
  });

  inFlightCardLoads.set(src, task);
  return task;
}

function getResolvedCardSrc(src: string): string {
  return cardBlobUrlCache.get(src) ?? src;
}

/** Preload all 54 card PNGs into RAM blob URLs with bounded concurrency & retries. */
export function preloadDeckAssets(): void {
  if (deckPreloaded || typeof window === 'undefined' || typeof fetch === 'undefined') return;
  deckPreloaded = true;
  const srcs: string[] = [];
  for (const suit of ['S', 'H', 'D', 'C']) {
    for (const rank of Object.values(ASSET_RANK)) {
      srcs.push(`/cards/${rank}${suit}.png`);
    }
  }
  srcs.push('/cards/JOKER.png', '/cards/BACK.png', '/cards/WILD_ACE.png');

  let cursor = 0;
  const worker = async () => {
    while (cursor < srcs.length) {
      const next = srcs[cursor++];
      await cacheSingleCardAsset(next);
    }
  };
  const concurrency = 4;
  for (let i = 0; i < concurrency; i++) {
    void worker();
  }
}

/** Resolve a card PNG via the in-memory blob cache with bounded retries on load errors. */
export function useCachedCardSrc(rawSrc: string) {
  const [imgSrc, setImgSrc] = useState<string>(() => getResolvedCardSrc(rawSrc));
  const [loaded, setLoaded] = useState<boolean>(() => cardBlobUrlCache.has(rawSrc));
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const cached = cardBlobUrlCache.get(rawSrc);
    if (cached) {
      setImgSrc(cached);
      setLoaded(true);
      return;
    }
    let cancelled = false;
    setImgSrc(rawSrc);
    setLoaded(false);
    setRetryCount(0);
    cacheSingleCardAsset(rawSrc).then((blobUrl) => {
      if (!cancelled && blobUrl) {
        setImgSrc(blobUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [rawSrc]);

  const handleLoad = () => setLoaded(true);

  const handleError = () => {
    if (retryCount < 3) {
      const nextAttempt = retryCount + 1;
      setRetryCount(nextAttempt);
      window.setTimeout(() => {
        setImgSrc(`${rawSrc}?retry=${nextAttempt}`);
      }, 350 * nextAttempt);
    }
  };

  return { imgSrc, loaded, handleLoad, handleError };
}

interface CardFaceContentProps {
  card: Card;
  size?: 'sm' | 'md' | 'lg';
  badge?: string;
}

/** Shared card front face with instant vector-text fallback until the cached PNG decodes. */
export function CardFaceContent({ card, size = 'md', badge }: CardFaceContentProps) {
  const isJoker = Boolean(card.is_joker || card.suit === 'j' || card.rank === 15);
  const isWildAce = Boolean(card.is_wild_ace || card.suit === 'w');
  const rawSrc = getCardImageSrc(card);
  const { imgSrc, loaded, handleLoad, handleError } = useCachedCardSrc(rawSrc);

  const rankLabel = isJoker ? 'JKR' : (ASSET_RANK[card.rank] ?? String(card.rank));
  const suitMeta = SUIT_META[card.suit] ?? { symbol: '★', colorClass: 'text-amber-600' };

  return (
    <>
      {/* Crisp instant fallback face shown only until the PNG finishes loading/decoding */}
      {!loaded && isWildAce && (
        <div className="absolute inset-0 rounded-[5px] border border-primary/70 bg-gradient-to-b from-[#faf8f5] to-[#f2e8cf] flex flex-col items-center justify-center leading-none font-bold pointer-events-none">
          <span className={`${size === 'sm' ? 'text-[11px]' : 'text-sm md:text-base'} text-[#1b1f24]`}>
            A
          </span>
          <span className={`${size === 'sm' ? 'text-[7px]' : 'text-[9px] md:text-[10px]'} tracking-tight mt-0.5`}>
            <span className="text-[#1b1f24]">♠</span>
            <span className="text-[#b91c1c]">♥</span>
            <span className="text-[#15803d]">♦</span>
            <span className="text-[#a16207]">♣</span>
          </span>
        </div>
      )}
      {!loaded && !isWildAce && (
        <div
          className={`absolute inset-0 rounded-[5px] border border-black/15 bg-[#faf8f5] flex flex-col items-center justify-center leading-none font-bold pointer-events-none ${suitMeta.colorClass}`}
        >
          <span className={size === 'sm' ? 'text-[10px]' : 'text-xs md:text-sm'}>{rankLabel}</span>
          <span className={size === 'sm' ? 'text-xs' : 'text-sm md:text-base'}>{suitMeta.symbol}</span>
        </div>
      )}

      <img
        src={imgSrc}
        alt={isJoker ? 'Joker' : isWildAce ? 'Wild Ace' : card.code}
        draggable={false}
        loading="eager"
        decoding="async"
        onLoad={handleLoad}
        onError={handleError}
        style={{ imageRendering: '-webkit-optimize-contrast' }}
        className={`relative z-[1] w-full h-full object-cover pointer-events-none select-none rounded-[5px] transition-opacity duration-100 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {badge && (
        <span className="absolute z-10 -top-2 left-1/2 -translate-x-1/2 bg-primary text-on-primary font-label-fine text-[8px] px-1.5 py-0.5 rounded-full uppercase tracking-wider font-bold shadow">
          {badge}
        </span>
      )}
    </>
  );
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
      className={`relative rounded-[5px] bg-[#faf8f5] select-none flex items-center justify-center transition-all ${dims} ${
        highlighted
          ? 'ring-[3px] ring-primary shadow-[0_0_24px_rgba(242,202,80,0.95)] z-20'
          : size === 'lg'
            ? 'shadow-[0_10px_22px_rgba(0,0,0,0.75)]'
            : 'shadow-[0_5px_12px_rgba(0,0,0,0.65)]'
      } ${selected ? 'ring-2 ring-primary -translate-y-2' : ''} ${
        onClick ? 'cursor-pointer' : ''
      } ${className}`}
    >
      <CardFaceContent card={card} size={size} badge={badge} />
    </motion.div>
  );
}

export function CardBack({ count = 2 }: { count?: number }) {
  const { imgSrc } = useCachedCardSrc('/cards/BACK.png');

  return (
    <div className={`flex ${count > 3 ? '-space-x-2.5 md:-space-x-2' : '-space-x-2'} ml-auto flex-shrink-0`}>
      {Array.from({ length: count }).map((_, idx) => (
        <img
          key={idx}
          src={imgSrc}
          alt="Card back"
          draggable={false}
          loading="eager"
          decoding="async"
          style={{ imageRendering: '-webkit-optimize-contrast' }}
          className="w-4 md:w-[18px] aspect-[25/36] object-cover shadow-sm flex-shrink-0 select-none rounded-[2px] bg-[#163f31] border border-primary/25"
        />
      ))}
    </div>
  );
}
