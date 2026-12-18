import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';
import { useRoom } from '../../hooks/useRoom';
import { useGameStore } from '../../store/useGameStore';
import { Card } from '../../store/types';
import { MaterialIcon } from '../shared/MaterialIcon';
import { AntehausLogo } from '../shared/AntehausLogo';
import { PlayingCard } from '../table/PlayingCard';

const ROYAL_FLUSH_CARDS: Card[] = [
  { rank: 10, suit: 's', code: 'Ts' },
  { rank: 11, suit: 's', code: 'Js' },
  { rank: 12, suit: 's', code: 'Qs' },
  { rank: 13, suit: 's', code: 'Ks' },
  { rank: 14, suit: 's', code: 'As' },
];

const FELT_GRADIENTS: Record<'emerald' | 'obsidian' | 'burgundy', string> = {
  emerald: 'from-[#163f31] via-[#103427] to-[#0c281e]',
  obsidian: 'from-[#232732] via-[#171a22] to-[#0e1016]',
  burgundy: 'from-[#4d1a24] via-[#341018] to-[#20080d]',
};

interface HomescreenTiltCardProps {
  card: Card;
  index: number;
  interactive?: boolean;
}

/**
 * Fixed-slot homescreen card with an independent 3D pivot and cursor-tracking front gloss.
 * Card position stays locked in the felt grid (zero x/y translation); only its front tilts.
 */
function HomescreenTiltCard({ card, index, interactive = true }: HomescreenTiltCardProps) {
  const slotRef = useRef<HTMLDivElement>(null);

  const targetRotateX = useMotionValue(0);
  const targetRotateY = useMotionValue(0);
  const targetGlossX = useMotionValue(50);
  const targetGlossY = useMotionValue(50);
  const targetGlossOpacity = useMotionValue(0);

  const rotateX = useSpring(targetRotateX, { stiffness: 170, damping: 22, mass: 0.55 });
  const rotateY = useSpring(targetRotateY, { stiffness: 170, damping: 22, mass: 0.55 });
  const glossX = useSpring(targetGlossX, { stiffness: 180, damping: 24 });
  const glossY = useSpring(targetGlossY, { stiffness: 180, damping: 24 });
  const glossOpacity = useSpring(targetGlossOpacity, { stiffness: 130, damping: 24 });

  const glossBackground = useMotionTemplate`radial-gradient(circle at ${glossX}% ${glossY}%, rgba(255, 248, 224, 0.34) 0%, rgba(242, 202, 80, 0.16) 34%, transparent 70%)`;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!interactive || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      targetRotateX.set(0);
      targetRotateY.set(0);
      targetGlossOpacity.set(0);
      return;
    }

    const resetTilt = () => {
      targetRotateX.set(0);
      targetRotateY.set(0);
      targetGlossOpacity.set(0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !slotRef.current) return;
      const rect = slotRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;

      const nx = Math.tanh(dx / 240);
      const ny = Math.tanh(dy / 240);

      targetRotateY.set(nx * 12);
      targetRotateX.set(-ny * 10);
      targetGlossX.set(50 + nx * 38);
      targetGlossY.set(50 + ny * 38);

      const proximity = Math.exp(-(dx * dx + dy * dy) / (240 * 240));
      targetGlossOpacity.set(0.5 + 0.5 * proximity);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', resetTilt);
    window.addEventListener('blur', resetTilt);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', resetTilt);
      window.removeEventListener('blur', resetTilt);
    };
  }, [interactive, targetGlossOpacity, targetGlossX, targetGlossY, targetRotateX, targetRotateY]);

  return (
    <div ref={slotRef} style={{ perspective: 750 }}>
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
          transformOrigin: 'center center',
        }}
        className="relative will-change-transform"
      >
        <PlayingCard
          card={card}
          size="lg"
          index={index}
          className="!w-[clamp(48px,13.5vw,54px)] sm:!w-14 md:!w-16 lg:!w-[72px] shadow-[0_12px_26px_rgba(0,0,0,0.58)]"
        />
        <motion.div
          aria-hidden="true"
          className="absolute inset-0 rounded-[5px] pointer-events-none z-[5]"
          style={{
            background: glossBackground,
            opacity: glossOpacity,
          }}
        />
      </motion.div>
    </div>
  );
}

type IntroStage = 'tease' | 'flip' | 'glide_left' | 'sweep_right' | 'panel' | 'done';

interface IntroOffsets {
  dxCenter: number;
  dyCenter: number;
  dxSlot0: number;
  dySlot0: number;
}

const INTRO_CARD_SIZE_CLASSES =
  'w-[clamp(48px,13.5vw,54px)] sm:w-14 md:w-16 lg:w-[72px] aspect-[25/36]';

function HeroIntroAce({
  stage,
  offsets,
}: {
  stage: IntroStage;
  offsets: IntroOffsets;
}) {
  const { dxCenter, dyCenter, dxSlot0, dySlot0 } = offsets;

  const animateProps =
    stage === 'tease'
      ? {
          x: dxCenter,
          y: dyCenter,
          scale: [1.18, 1.24, 1.19, 1.24, 1.18],
          rotateY: [180, 166, 194, 170, 180],
          rotateX: [0, 7, -4, 6, 0],
          rotateZ: [0, -3.5, 3, -2, 0],
          transition: { duration: 1.9, ease: 'easeInOut' as const },
        }
      : stage === 'flip'
        ? {
            x: dxCenter,
            y: dyCenter,
            scale: [1.18, 1.36, 1.18],
            rotateY: [180, 0],
            rotateX: [4, -6, 0],
            rotateZ: [0, 2, 0],
            transition: { duration: 1.25, ease: [0.22, 1, 0.36, 1] as const },
          }
        : stage === 'glide_left'
          ? {
              x: dxSlot0,
              y: dySlot0,
              scale: 1,
              rotateY: 0,
              rotateX: 0,
              rotateZ: 0,
              transition: { duration: 0.62, ease: [0.25, 1, 0.5, 1] as const },
            }
          : {
              x: 0,
              y: 0,
              scale: 1,
              rotateY: 0,
              rotateX: 0,
              rotateZ: 0,
              transition: { duration: 1.08, ease: 'linear' as const },
            };

  return (
    <div
      className="absolute inset-0 z-40 pointer-events-none"
      style={{ perspective: 950 }}
      aria-hidden="true"
    >
      <motion.div
        initial={{
          x: dxCenter,
          y: dyCenter,
          scale: 1.18,
          rotateY: 180,
          rotateX: 0,
          rotateZ: 0,
        }}
        animate={animateProps}
        style={{ transformStyle: 'preserve-3d', transformOrigin: 'center center' }}
        className={`relative will-change-transform ${INTRO_CARD_SIZE_CLASSES}`}
      >
        {/* Golden Reveal Burst Halo during 2–4s flip */}
        {stage === 'flip' && (
          <motion.div
            initial={{ opacity: 0, scale: 0.75 }}
            animate={{ opacity: [0, 0.9, 0.25], scale: [0.75, 1.4, 1.1] }}
            transition={{ duration: 1.3, ease: 'easeOut' }}
            className="absolute -inset-4 rounded-2xl pointer-events-none"
            style={{
              background:
                'radial-gradient(circle, rgba(242, 202, 80, 0.42) 0%, rgba(217, 95, 38, 0.16) 45%, transparent 74%)',
            }}
          />
        )}

        {/* Front Face: Ace of Spades */}
        <div
          className="absolute inset-0 rounded-[5px] bg-[#faf8f5] overflow-hidden shadow-[0_14px_30px_rgba(0,0,0,0.68)]"
          style={{ backfaceVisibility: 'hidden' }}
        >
          <img
            src="/cards/AS.png"
            alt="As"
            draggable={false}
            className="w-full h-full object-cover select-none"
          />
        </div>

        {/* Back Face: Teasing Card Back */}
        <div
          className={`absolute inset-0 rounded-[5px] bg-[#163f31] overflow-hidden border shadow-[0_14px_30px_rgba(0,0,0,0.72)] transition-colors ${
            stage === 'tease'
              ? 'border-primary/70 shadow-[0_0_24px_rgba(242,202,80,0.35)]'
              : 'border-primary/35'
          }`}
          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
        >
          <img
            src="/cards/BACK.png"
            alt="Card back"
            draggable={false}
            className="w-full h-full object-cover select-none"
          />
        </div>
      </motion.div>
    </div>
  );
}

export function LobbyFlow() {
  const { createRoom, joinRoom } = useRoom();
  const pendingStatus = useGameStore((s) => s.pendingStatus);
  const session = useGameStore((s) => s.session);
  const connected = useGameStore((s) => s.connected);
  const lastError = useGameStore((s) => s.lastError);
  const feltTheme = useGameStore((s) => s.feltTheme);
  const resetAll = useGameStore((s) => s.resetAll);

  const [tab, setTab] = useState<'join' | 'create'>('create');
  const [displayName, setDisplayName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [sb, setSb] = useState(10);
  const [bb, setBb] = useState(20);
  const [startingStack, setStartingStack] = useState(2000);
  const [modeCount, setModeCount] = useState<number>(24);

  useEffect(() => {
    let active = true;
    fetch('/health')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.modes) && data.modes.length > 0) {
          setModeCount(data.modes.length);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const shouldSkipIntro =
    typeof window !== 'undefined' &&
    (Boolean(new URLSearchParams(window.location.search).get('room')) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const [introStage, setIntroStage] = useState<IntroStage>(() =>
    shouldSkipIntro ? 'done' : 'tease'
  );
  const [introOffsets, setIntroOffsets] = useState<IntroOffsets | null>(null);

  const feltRef = useRef<HTMLDivElement>(null);
  const slot0Ref = useRef<HTMLDivElement>(null);
  const slot4Ref = useRef<HTMLDivElement>(null);
  const introTimersRef = useRef<number[]>([]);

  const clearIntroTimers = useCallback(() => {
    introTimersRef.current.forEach((id) => window.clearTimeout(id));
    introTimersRef.current = [];
  }, []);

  const skipIntro = useCallback(() => {
    clearIntroTimers();
    setIntroStage((prev) => (prev === 'done' ? prev : 'done'));
  }, [clearIntroTimers]);

  useEffect(() => {
    const paramRoom = new URLSearchParams(window.location.search).get('room');
    if (paramRoom) {
      setRoomCode(paramRoom.toUpperCase());
      setTab('join');
      clearIntroTimers();
      setIntroStage('done');
    }
  }, [clearIntroTimers]);

  useLayoutEffect(() => {
    if (pendingStatus === 'pending' || introStage === 'done') return;

    const measure = () => {
      if (!feltRef.current || !slot0Ref.current || !slot4Ref.current) return;
      const feltRect = feltRef.current.getBoundingClientRect();
      const s0Rect = slot0Ref.current.getBoundingClientRect();
      const s4Rect = slot4Ref.current.getBoundingClientRect();

      const feltCx = feltRect.left + feltRect.width / 2;
      const feltCy = feltRect.top + feltRect.height / 2;
      const s4Cx = s4Rect.left + s4Rect.width / 2;
      const s4Cy = s4Rect.top + s4Rect.height / 2;
      const s0Cx = s0Rect.left + s0Rect.width / 2;
      const s0Cy = s0Rect.top + s0Rect.height / 2;

      setIntroOffsets({
        dxCenter: feltCx - s4Cx,
        dyCenter: feltCy - s4Cy,
        dxSlot0: s0Cx - s4Cx,
        dySlot0: s0Cy - s4Cy,
      });
    };

    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [introStage, pendingStatus]);

  const isIntroDone = introStage === 'done';

  useEffect(() => {
    if (pendingStatus === 'pending' || isIntroDone) {
      clearIntroTimers();
      return;
    }

    const safeAdvance = (next: IntroStage) => {
      setIntroStage((prev) => (prev === 'done' ? 'done' : next));
    };

    introTimersRef.current = [
      window.setTimeout(() => safeAdvance('flip'), 2000),
      window.setTimeout(() => safeAdvance('glide_left'), 4000),
      window.setTimeout(() => safeAdvance('sweep_right'), 4650),
      window.setTimeout(() => safeAdvance('panel'), 6000),
      window.setTimeout(() => safeAdvance('done'), 8000),
    ];

    return () => {
      clearIntroTimers();
    };
  }, [pendingStatus, isIntroDone, clearIntroTimers]);

  if (pendingStatus === 'pending') {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_68%_58%_at_50%_42%,_rgba(39,78,64,0.16)_0%,_rgba(17,19,25,0.45)_55%,_transparent_100%)]" />
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10 w-full max-w-md bg-surface-container-low/95 border border-outline-variant/50 rounded-xl p-8 text-center shadow-[0_28px_72px_rgba(0,0,0,0.85)]"
        >
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-secondary-container/60 border border-secondary/30 flex items-center justify-center">
            <MaterialIcon name="door_front" className="text-secondary text-3xl animate-pulse" />
          </div>
          <span className="font-label-fine text-[10px] uppercase tracking-[0.2em] text-primary">
            Salon Admission Queue
          </span>
          <h1 className="font-headline-lg text-2xl text-on-surface mt-1">
            Waiting for Host Approval
          </h1>
          <p className="text-on-surface-variant text-xs mt-3 leading-relaxed">
            You knocked on private table{' '}
            <strong className="text-primary">{session?.roomCode}</strong> as{' '}
            <strong className="text-on-surface">{session?.displayName}</strong>. Your seat and
            buy-in will activate once the Host admits you.
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="mt-6 px-4 py-2 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface-variant text-xs font-label-action uppercase tracking-wider"
          >
            Cancel Knock
          </button>
        </motion.div>
      </div>
    );
  }

  const cardsSettled = introStage === 'panel' || introStage === 'done';
  const panelVisible = introStage === 'panel' || introStage === 'done';
  const showHeroOverlay = Boolean(introOffsets && !cardsSettled);

  return (
    <div
      onClick={introStage !== 'done' ? skipIntro : undefined}
      className="relative min-h-screen w-full text-on-surface overflow-x-hidden flex flex-col justify-between px-3 sm:px-6 py-2.5 sm:py-3.5"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(39, 78, 64, 0.16) 0%, rgba(17, 19, 25, 0.45) 55%, transparent 100%)',
      }}
    >
      <div className="relative z-10 w-full flex-1 flex flex-col justify-between gap-2">
        {/* Top Minimal Salon Header */}
        <header className="w-full flex items-center justify-between gap-3 z-20 flex-shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-surface-container-low/90 border border-outline-variant/80 flex items-center justify-center text-primary shrink-0 shadow-[0_2px_12px_rgba(242,202,80,0.18)]">
              <AntehausLogo className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
            </div>
            <div className="flex flex-col min-w-0">
              <h1 className="font-display-hero text-xl sm:text-2xl md:text-[30px] tracking-[2.5px] sm:tracking-[3.5px] text-primary uppercase leading-none font-semibold">
                ANTEHAUS
              </h1>
              <p className="font-label-fine text-[9px] sm:text-[10px] tracking-[1.3px] text-outline uppercase mt-0.5 truncate">
                PRIVATE SALON POKER • INVITE ONLY
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-low/90 border border-outline-variant/70 shrink-0 font-label-fine text-[10px] uppercase tracking-wider ${connected ? 'text-secondary' : 'text-error'
              }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${connected ? 'bg-secondary animate-pulse' : 'bg-error'}`}
              aria-hidden="true"
            />
            <span className="hidden xs:inline sm:inline">{connected ? 'Live' : 'Connecting'}</span>
          </div>
        </header>

        {/* Main Centerpiece: Luxury Oval Poker Table + Floating Entry Panel */}
        <main className="flex-1 flex flex-col items-center justify-center py-1 px-1 md:px-10 relative min-h-0">
          <div className="relative w-full flex flex-col items-center">
            {/* Outer Padded Charcoal Armrest Rail — matched to in-game OvalTable width */}
            <div className="w-full max-w-[340px] md:max-w-[1140px] rounded-[64px] sm:rounded-[110px] md:rounded-full p-2 sm:p-3 lg:p-3.5 bg-gradient-to-b from-surface-container-high to-surface-container-low border border-outline-variant/80 shadow-[0_24px_70px_rgba(0,0,0,0.85)] relative">
              {/* Thin Metallic Gold Inlay Trim */}
              <div
                className="w-full rounded-[56px] sm:rounded-[100px] md:rounded-full p-1 sm:p-1.5"
                style={{ border: '1px solid rgba(242, 202, 80, 0.16)' }}
              >
                {/* Matte Deep Felt Interior */}
                <div
                  ref={feltRef}
                  className={`relative w-full min-h-[240px] sm:min-h-[280px] md:min-h-[305px] lg:min-h-[325px] rounded-[50px] sm:rounded-[92px] md:rounded-full bg-gradient-to-b ${FELT_GRADIENTS[feltTheme]} overflow-hidden flex flex-col items-center pt-3.5 sm:pt-4 md:pt-5 pb-20 sm:pb-24 md:pb-28 px-2 sm:px-8`}
                  style={{ boxShadow: 'inset 0 12px 36px rgba(0, 0, 0, 0.72)' }}
                >
                  {/* Warm Overhead Community Spotlight */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(ellipse at 50% 35%, rgba(242, 202, 80, 0.14) 0%, rgba(242, 202, 80, 0.03) 45%, transparent 72%)',
                    }}
                  />

                  {/* Micro Dot-Grid Texture */}
                  <div
                    className="absolute inset-0 pointer-events-none opacity-[0.035]"
                    style={{
                      backgroundImage: 'radial-gradient(rgba(242, 202, 80, 0.9) 1px, transparent 1px)',
                      backgroundSize: '16px 16px',
                    }}
                    aria-hidden="true"
                  />

                  {/* Inset Hairline Gold Betting Track Border */}
                  <div
                    className="absolute inset-3 sm:inset-4 lg:inset-6 rounded-[40px] sm:rounded-[80px] md:rounded-full pointer-events-none"
                    style={{ border: '1px solid rgba(242, 202, 80, 0.12)' }}
                    aria-hidden="true"
                  />

                  {/* Centered Low-Opacity Gold Antehaus Watermark Emblem */}
                  <div
                    className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.06] text-primary"
                    aria-hidden="true"
                  >
                    <AntehausLogo className="w-28 h-28 sm:w-40 sm:h-40 lg:w-48 lg:h-48 text-primary" />
                  </div>

                  {/* Upper-Center Royal Flush Community Board Showcase */}
                  <div className="relative z-30 flex flex-col items-center gap-2 mt-0.5">
                    <div
                      className="grid grid-cols-5 gap-1.5 sm:gap-2.5 lg:gap-3 items-center justify-center"
                      aria-label="Royal Flush community cards showcase"
                    >
                      {ROYAL_FLUSH_CARDS.map((card, idx) => {
                        const isAceSlot = idx === ROYAL_FLUSH_CARDS.length - 1;
                        const isSweepingTrail = introStage === 'sweep_right' && !isAceSlot;
                        const isRevealedSlot = cardsSettled || isSweepingTrail;

                        return (
                          <div
                            key={card.code}
                            ref={idx === 0 ? slot0Ref : isAceSlot ? slot4Ref : undefined}
                            className="relative"
                          >
                            <motion.div
                              initial={false}
                              animate={{
                                opacity: isRevealedSlot ? 1 : 0,
                                scale: isRevealedSlot ? 1 : 0.9,
                              }}
                              transition={
                                isSweepingTrail
                                  ? {
                                      duration: 0.22,
                                      delay: idx * 0.23,
                                      ease: 'easeOut',
                                    }
                                  : { duration: isAceSlot ? 0 : 0.12 }
                              }
                              className={isRevealedSlot ? '' : 'pointer-events-none'}
                            >
                              <HomescreenTiltCard
                                card={card}
                                index={idx}
                                interactive={cardsSettled}
                              />
                            </motion.div>

                            {isAceSlot && showHeroOverlay && introOffsets && (
                              <HeroIntroAce stage={introStage} offsets={introOffsets} />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Host / Player Entry Panel (Overlaid on Lower Table Half, Directly Below Royal Flush) */}
            <motion.section
              initial={
                shouldSkipIntro
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: -96, scale: 0.92 }
              }
              animate={
                panelVisible
                  ? { opacity: 1, y: 0, scale: 1 }
                  : { opacity: 0, y: -96, scale: 0.92 }
              }
              transition={{
                duration: introStage === 'done' ? 0.3 : 1.65,
                ease: [0.22, 1, 0.36, 1],
              }}
              aria-label="Private Salon Entry"
              className={`relative z-20 -mt-20 sm:-mt-28 md:-mt-44 lg:-mt-48 w-full max-w-md rounded-xl bg-surface-container-low/92 backdrop-blur-xl border border-outline-variant/85 p-4 ${
                panelVisible ? '' : 'pointer-events-none'
              }`}
              style={{
                boxShadow:
                  '0 28px 72px rgba(0, 0, 0, 0.78), 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(242, 202, 80, 0.08)',
              }}
            >
              {(pendingStatus === 'rejected' || pendingStatus === 'kicked') && (
                <div className="mb-2.5 p-2 rounded-lg bg-error-container/60 border border-error/40 text-on-error-container text-xs">
                  {pendingStatus === 'rejected'
                    ? 'Your admission request was declined by the Host.'
                    : 'You were removed from the table by the Host.'}
                </div>
              )}

              {lastError && (
                <div className="mb-2.5 p-2 rounded-lg bg-error-container/60 border border-error/40 text-on-error-container text-xs">
                  {lastError}
                </div>
              )}

              {/* Segmented 2-Tab Switch */}
              <div
                role="tablist"
                aria-label="Salon entry mode"
                className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-surface-container-lowest border border-outline-variant/70 mb-3"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'create'}
                  onClick={() => setTab('create')}
                  className={`py-1.5 px-2 sm:px-3 rounded-md font-label-action text-[11px] uppercase tracking-wider transition-all ${tab === 'create'
                    ? 'bg-gradient-to-b from-primary to-primary-container text-on-primary font-bold shadow'
                    : 'text-on-surface-variant hover:text-primary'
                    }`}
                >
                  Host Private Room
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'join'}
                  onClick={() => setTab('join')}
                  className={`py-1.5 px-2 sm:px-3 rounded-md font-label-action text-[11px] uppercase tracking-wider transition-all ${tab === 'join'
                    ? 'bg-gradient-to-b from-primary to-primary-container text-on-primary font-bold shadow'
                    : 'text-on-surface-variant hover:text-primary'
                    }`}
                >
                  Join With Code
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = displayName.trim();
                  if (!clean) return;
                  if (tab === 'create') {
                    createRoom(clean, { small_blind: sb, big_blind: bb }, startingStack);
                  } else {
                    if (!roomCode.trim()) return;
                    joinRoom(roomCode, clean);
                  }
                }}
                className="flex flex-col gap-2.5"
              >
                <div>
                  <label className="block font-label-fine text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">
                    Display Name
                  </label>
                  <input
                    required
                    maxLength={24}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your salon alias"
                    className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-3 py-2 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
                  />
                </div>

                {tab === 'join' ? (
                  <div>
                    <label className="block font-label-fine text-[10px] uppercase tracking-widest text-outline mb-1">
                      Room Invite Code
                    </label>
                    <input
                      required
                      maxLength={5}
                      value={roomCode}
                      onChange={(e) =>
                        setRoomCode(e.target.value.toUpperCase().replace(/[^2-9TJQKA]/g, ''))
                      }
                      placeholder="K7T2A"
                      className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-3 py-1.5 text-center text-lg font-stack-counter font-bold text-primary tracking-[0.35em] uppercase placeholder:text-outline/50 focus:outline-none focus:border-primary"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                    <div>
                      <label className="block font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider text-outline mb-1">
                        Small Blind
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={sb}
                        onChange={(e) => setSb(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-2 py-1.5 text-center text-base font-stack-counter font-bold text-primary tabular-nums focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider text-outline mb-1">
                        Big Blind
                      </label>
                      <input
                        type="number"
                        min={2}
                        value={bb}
                        onChange={(e) => setBb(Math.max(2, Number(e.target.value) || 2))}
                        className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-2 py-1.5 text-center text-base font-stack-counter font-bold text-primary tabular-nums focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider text-outline mb-1">
                        Entry Stack
                      </label>
                      <input
                        type="number"
                        min={100}
                        step={100}
                        value={startingStack}
                        onChange={(e) =>
                          setStartingStack(Math.max(100, Number(e.target.value) || 100))
                        }
                        className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-2 py-1.5 text-center text-base font-stack-counter font-bold text-secondary tabular-nums focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full mt-0.5 py-2.5 rounded-lg bg-gradient-to-b from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-[1.8px] font-bold shadow-[0_8px_24px_rgba(242,202,80,0.28)] hover:brightness-105 active:scale-[0.99] transition-all"
                >
                  {tab === 'create' ? 'OPEN PRIVATE TABLE' : 'KNOCK TO ENTER SALON'}
                </button>
              </form>
            </motion.section>
          </div>
        </main>

        {/* Subtle Salon Footer */}
        <footer className="w-full flex items-center justify-between gap-3 text-outline z-10 flex-shrink-0">
          <span className="font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider">
            PRIVATE SALON • {modeCount} MODES
          </span>
          {introStage !== 'done' && (
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              className="font-label-fine text-[9px] sm:text-[10px] uppercase tracking-[1.6px] text-primary/75 animate-pulse"
            >
              Click anywhere to skip
            </motion.span>
          )}
          <span className="font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider">
            ENCRYPTED PRIVATE ROOMS
          </span>
        </footer>
      </div>
    </div>
  );
}
